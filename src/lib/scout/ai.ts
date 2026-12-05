import "server-only";
import { CLAUDE_MODEL, getClaude } from "@/lib/claude";
import type Anthropic from "@anthropic-ai/sdk";
import { ThinkingLevel } from "@google/genai";
import { GEMINI_MODEL, getGemini } from "@/lib/gemini";
import { isGeminiCoolingDown, noteGeminiError } from "@/lib/gemini-cooldown";
import { ARM_SLOTS, CONSISTENCY, SETUPS, STABILITY, validateAnalysis, type VideoAnalysis } from "./analysis";
import { DEFAULT_MIN_INNINGS, PREF_KEYS, PREFS, validateCriteria, type Criteria } from "./criteria";
import { extractFrames, FRAME_FPS } from "./frames";
import type { Evaluation } from "./recommend";

// LLM은 (a) 문장→조건 JSON (b) 영상 관찰 (c) 계산 결과→추천 사유 문장만 한다.
// 출력은 JSON 스키마로 받아 코드로 검증하고, 실패하면 1회 재시도, 그래도 실패하면 오류를 던진다.

/** e2e 테스트에서만 AI를 부르지 않는다. 배포(Vercel)에서는 절대 켜지지 않는다 */
export const aiDisabled = () => process.env.AI_DISABLED === "1" && !process.env.VERCEL;

/** 영상 분석만 끄기 (Gemini 영상 한도가 없을 때 로컬 데모용). 배포에서는 무시 */
export const videoAiDisabled = () => aiDisabled() || (process.env.AI_VIDEO_DISABLED === "1" && !process.env.VERCEL);

export class AiError extends Error {}

/** 사용자에게 보여 줄 수 있게 API 오류를 한 줄로 */
export function friendly(message: string): string {
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(message)) return "Gemini API 사용 한도를 넘었습니다. 잠시 뒤 다시 시도해 주세요.";
  if (/503|UNAVAILABLE|overloaded/i.test(message)) return "Gemini 서버가 혼잡합니다. 잠시 뒤 다시 시도해 주세요.";
  if (/검증 실패/.test(message)) return `AI 응답 형식이 맞지 않았습니다 (${message.slice(0, 120)})`;
  return message.slice(0, 160);
}

/** 화면의 최대 대기 시간보다 먼저 서버가 답하도록 AI 호출마다 남은 시간만큼만 기다린다 */
export const AI_BUDGET_MS = { criteria: 16_000, reasons: 24_000, video: 68_000 } as const;
const MIN_ATTEMPT_MS = 2_500;

class Deadline {
  private readonly end: number;
  constructor(ms: number) {
    this.end = Date.now() + ms;
  }
  left() {
    return this.end - Date.now();
  }
  /** 한 번 더 시도할 시간이 남았는지 */
  canTry() {
    return this.left() >= MIN_ATTEMPT_MS;
  }
  signal() {
    return AbortSignal.timeout(Math.max(1, this.left()));
  }
}

async function geminiJson(contents: Parameters<ReturnType<typeof getGemini>["models"]["generateContent"]>[0]["contents"], schema: Record<string, unknown>, signal: AbortSignal, thinking = ThinkingLevel.MINIMAL) {
  // 심사 플로우 전체가 3분 안에 끝나야 해서 생각 수준을 낮춘다 (형식은 스키마+코드 검증이 지킨다)
  const res = await getGemini().models.generateContent({
    model: GEMINI_MODEL,
    contents,
    config: { responseMimeType: "application/json", responseJsonSchema: schema, temperature: 0, thinkingConfig: { thinkingLevel: thinking }, abortSignal: signal },
  });
  return JSON.parse(res.text ?? "") as unknown;
}

type ClaudeContent = Anthropic.Beta.BetaContentBlockParam[];

async function claudeJson(content: string | ClaudeContent, schema: Record<string, unknown>, signal: AbortSignal) {
  const res = await getClaude().beta.messages.create(
    {
      model: CLAUDE_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default", // 안전 분류기가 거절하면 서버가 다른 모델로 자동 재시도
      output_config: { effort: "low", format: { type: "json_schema", schema: strict(schema) } },
      messages: [{ role: "user", content }],
    },
    { signal, maxRetries: 0 }, // 재시도는 아래에서 마감 시간 안에서만 한다
  );
  if (res.stop_reason === "refusal") throw new Error("Claude가 요청을 거절했습니다");
  const block = res.content.find((b) => b.type === "text");
  if (!block || block.type !== "text") throw new Error("Claude 응답에 텍스트 없음");
  return JSON.parse(block.text) as unknown;
}

/** Claude 구조화 출력은 모든 object에 additionalProperties:false가 필요하다 */
function strict(schema: unknown): Record<string, unknown> {
  if (Array.isArray(schema)) return schema.map(strict) as unknown as Record<string, unknown>;
  if (!schema || typeof schema !== "object") return schema as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(schema)) out[k] = k === "enum" ? v : strict(v);
  if (out.type === "object") out.additionalProperties = false;
  delete out.minimum;
  delete out.maximum;
  return out;
}

/**
 * 텍스트 프롬프트 → 검증된 JSON. Gemini 2회(최초+재시도). Gemini가 레이트리밋이면
 * 텍스트 작업에 한해 Claude로 넘긴다(같은 스키마·검증).
 */
async function textJson<T>(prompt: string, schema: Record<string, unknown>, validate: (raw: unknown) => T, budgetMs: number): Promise<{ data: T; engine: string }> {
  const deadline = new Deadline(budgetMs);
  let lastError = "";
  if (!isGeminiCoolingDown()) {
    for (let attempt = 0; attempt < 2 && deadline.canTry(); attempt++) {
      try {
        return { data: validate(await geminiJson(prompt, schema, deadline.signal())), engine: GEMINI_MODEL };
      } catch (err) {
        lastError = (err as Error).message;
        console.warn(`[ai] Gemini 시도 ${attempt + 1} 실패:`, lastError.slice(0, 300));
        if (noteGeminiError(err)) break; // 레이트리밋 → 바로 Claude
      }
    }
  }
  if (process.env.ANTHROPIC_API_KEY) {
    for (let attempt = 0; attempt < 2 && deadline.canTry(); attempt++) {
      try {
        return { data: validate(await claudeJson(prompt, schema, deadline.signal())), engine: CLAUDE_MODEL };
      } catch (err) {
        lastError = (err as Error).message;
        console.warn(`[ai] Claude 시도 ${attempt + 1} 실패:`, lastError.slice(0, 300));
      }
    }
  }
  if (!deadline.canTry()) throw new AiError(`AI 응답이 ${Math.round(budgetMs / 1000)}초 안에 오지 않았습니다`);
  throw new AiError(lastError || "AI 호출 실패");
}

// ── (a) 스카우터 문장 → 조건 JSON ───────────────────────────────

const CRITERIA_SCHEMA = {
  type: "object",
  properties: {
    required: {
      type: "object",
      properties: {
        minGrade: { anyOf: [{ type: "integer", enum: [1, 2, 3] }, { type: "null" }] },
        maxGrade: { anyOf: [{ type: "integer", enum: [1, 2, 3] }, { type: "null" }] },
        throws: { anyOf: [{ type: "string", enum: ["R", "L"] }, { type: "null" }] },
        minInnings: { type: "number" },
      },
      required: ["minGrade", "maxGrade", "throws", "minInnings"],
    },
    preferences: {
      type: "array",
      items: {
        type: "object",
        properties: { key: { type: "string", enum: [...PREF_KEYS] }, weight: { type: "integer", minimum: 1, maximum: 100 } },
        required: ["key", "weight"],
      },
    },
    summary: { type: "string" },
  },
  required: ["required", "preferences", "summary"],
};

const CRITERIA_PROMPT = `너는 고교 야구 스카우터의 요청을 검색 조건 JSON으로 바꾼다. 대상은 고교 투수뿐이다.
required(필수 조건, 반드시 걸러야 하는 것):
- minGrade/maxGrade: 학년 범위(1~3). "2학년 이하" → maxGrade 2, minGrade null. 언급 없으면 null.
- throws: 우완 "R", 좌완 "L", 언급 없으면 null.
- minInnings: 표본 최소 이닝. 언급 없으면 ${DEFAULT_MIN_INNINGS}.
preferences(선호 조건, 점수로 반영):
${PREF_KEYS.map((k) => `- ${k}: ${PREFS[k].label} — ${PREFS[k].basis}`).join("\n")}
- 요청에 나온 선호만 넣는다. "투구폼이 안정적" → delivery_consistency(일관성)와 delivery_stability(중심 이동·착지) 중 맞는 것.
- weight는 중요도(합 100). 강조한 것에 더 준다. 비슷하면 나눈다.
summary: 해석 결과를 한국어 한 문장으로.
요청에 없는 조건을 지어내지 않는다.
요청: `;

export async function parseCriteria(text: string): Promise<{ data: Criteria; engine: string }> {
  if (aiDisabled()) return { data: ruleCriteria(text), engine: "테스트 모드(AI 미호출)" };
  return textJson(CRITERIA_PROMPT + text, CRITERIA_SCHEMA, validateCriteria, AI_BUDGET_MS.criteria);
}

/** 테스트 전용 규칙 해석기 */
function ruleCriteria(text: string): Criteria {
  const g = text.match(/([123])\s*학년\s*(이하|이상)?/);
  const prefs: { key: Criteria["preferences"][number]["key"]; weight: number }[] = [];
  if (/제구/.test(text)) prefs.push({ key: "control", weight: 40 });
  if (/삼진/.test(text)) prefs.push({ key: "strikeout", weight: 40 });
  if (/폼|동작/.test(text)) prefs.push({ key: "delivery_consistency", weight: 20 });
  if (!prefs.length) prefs.push({ key: "run_prevention", weight: 100 });
  return validateCriteria({
    required: {
      minGrade: g && g[2] === "이상" ? Number(g[1]) : g && !g[2] ? Number(g[1]) : null,
      maxGrade: g && g[2] !== "이상" ? Number(g[1]) : null,
      throws: /우완|우투/.test(text) ? "R" : /좌완|좌투/.test(text) ? "L" : null,
      minInnings: DEFAULT_MIN_INNINGS,
    },
    preferences: prefs,
    summary: "테스트 모드 규칙 해석",
  });
}

// ── (c) 계산 결과 → 추천 사유 ───────────────────────────────────

const REASONS_SCHEMA = {
  type: "object",
  properties: {
    reasons: {
      type: "array",
      items: { type: "object", properties: { playerId: { type: "string" }, reason: { type: "string" } }, required: ["playerId", "reason"] },
    },
  },
  required: ["reasons"],
};

export async function writeReasons(query: string, evals: Evaluation[]): Promise<{ data: Record<string, string>; engine: string }> {
  if (evals.length === 0) return { data: {}, engine: "없음" };
  if (aiDisabled()) {
    return {
      data: Object.fromEntries(evals.map((e) => [e.playerId, `[테스트 모드] ${e.prefs.filter((p) => p.score !== null).map((p) => `${p.label} ${p.score}점`).join(", ")}`])),
      engine: "테스트 모드(AI 미호출)",
    };
  }
  const facts = evals.map((e) => ({
    playerId: e.playerId,
    rank: e.rank,
    name: e.name,
    school: e.school,
    grade: e.grade,
    throws: e.throws === "R" ? "우완" : "좌완",
    innings: e.metrics.inningsLabel,
    totalScore: e.score,
    items: e.prefs.map((p) => ({ label: p.label, source: p.source, scoreInPool: p.score ?? "미측정", value: p.value })),
  }));
  const ids = new Set(evals.map((e) => e.playerId));
  const prompt = `스카우터 요청: "${query}"
아래는 코드가 계산한 추천 결과다(scoreInPool은 같은 조건 표본 안 백분위 0~100). 선수마다 추천 사유를 한국어 한 문장(80자 안팎)으로 쓴다.
- 주어진 수치와 영상 분석 문구만 인용한다. 새 수치·구속·평가를 지어내지 않는다.
- 이닝 수를 함께 언급해 표본 크기를 드러낸다.
- "미측정" 항목은 미측정이라고 짧게 밝힌다.
- playerId는 그대로 돌려준다.
${JSON.stringify(facts)}`;
  return textJson(prompt, REASONS_SCHEMA, (raw) => {
    const list = (raw as { reasons?: { playerId: string; reason: string }[] })?.reasons;
    if (!Array.isArray(list)) throw new Error("reasons가 배열이 아님");
    const out: Record<string, string> = {};
    for (const r of list) if (ids.has(r.playerId) && typeof r.reason === "string" && r.reason.trim()) out[r.playerId] = r.reason.trim();
    const missing = [...ids].filter((id) => !out[id]);
    if (missing.length) throw new Error(`추천 사유 누락 ${missing.length}명`);
    return out;
  }, AI_BUDGET_MS.reasons);
}

// ── (b) 영상 → 투구 동작 관찰 ──────────────────────────────────

const SEG = { type: "object", properties: { start: { type: "number" }, end: { type: "number" } }, required: ["start", "end"] };
const ANALYSIS_SCHEMA = {
  type: "object",
  properties: {
    pitches: {
      type: "array",
      items: {
        type: "object",
        properties: { start: { type: "number" }, end: { type: "number" }, setup: { type: "string", enum: [...SETUPS] }, armSlot: { type: "string", enum: [...ARM_SLOTS] }, note: { type: "string" } },
        required: ["start", "end", "setup", "armSlot", "note"],
      },
    },
    delivery: { type: "object", properties: { summary: { type: "string" }, evidence: { type: "array", items: SEG } }, required: ["summary", "evidence"] },
    weightTransfer: { type: "object", properties: { rating: { type: "string", enum: [...STABILITY] }, summary: { type: "string" }, evidence: { type: "array", items: SEG } }, required: ["rating", "summary", "evidence"] },
    consistency: { type: "object", properties: { rating: { type: "string", enum: [...CONSISTENCY] }, summary: { type: "string" }, evidence: { type: "array", items: SEG } }, required: ["rating", "summary", "evidence"] },
    limitations: { type: "array", items: { type: "string" } },
  },
  required: ["pitches", "delivery", "weightTransfer", "consistency", "limitations"],
};

const ANALYSIS_PROMPT = `이 영상은 고교 투수의 투구 장면이다. 영상에서 실제로 보이는 것만 관찰해 JSON으로 답한다. 시각은 영상 시작 기준 초(소수 1자리).
- pitches: 투구 장면마다 시작(준비 동작 시작)·끝(공을 놓고 팔로스루가 끝난 때), 준비 자세(setup), 팔 각도(armSlot), 한 줄 메모.
- delivery: 투구폼의 정성적 특성(다리 들기, 팔 스윙, 릴리스 등)과 근거 구간.
- weightTransfer: 중심 이동과 착지 이후 동작이 안정적인지 rating과 설명, 근거 구간.
- consistency: 여러 투구 장면 간 동작이 얼마나 일관적인지 rating과 설명, 근거 구간. 투구 장면이 1개뿐이면 "판단 불가".
- limitations: 이 영상으로 판단할 수 없는 것(구속, 회전수, 구종, 촬영 각도 때문에 안 보이는 부위 등)을 구체적으로.
보이지 않으면 "판단 불가"를 쓰고 추정하지 않는다. 구속·회전수·관절 각도 수치를 만들어 내지 않는다.`;

export async function analyzeVideo(video: { bytes: Buffer; mimeType: string } | null): Promise<{ data: VideoAnalysis; engine: string }> {
  if (videoAiDisabled()) return { data: TEST_ANALYSIS, engine: "테스트 모드(AI 미호출)" };
  if (!video) throw new AiError("영상 파일을 불러오지 못했습니다");
  let lastError = "";
  const deadline = new Deadline(AI_BUDGET_MS.video);
  const hasClaude = !!process.env.ANTHROPIC_API_KEY;
  const CLAUDE_RESERVE_MS = 25_000; // Gemini가 늦으면 Claude 폴백할 시간을 남겨 둔다
  // 순서: Gemini(영상 직접) → 429·503이면 5분간 건너뛰고, 실패하면 Claude(프레임 이미지)
  for (let attempt = 0; attempt < 2 && !isGeminiCoolingDown() && deadline.left() - (hasClaude ? CLAUDE_RESERVE_MS : 0) >= MIN_ATTEMPT_MS; attempt++) {
    try {
      const raw = await geminiJson(
        [{ role: "user", parts: [{ inlineData: { data: video.bytes.toString("base64"), mimeType: video.mimeType } }, { text: ANALYSIS_PROMPT }] }],
        ANALYSIS_SCHEMA,
        AbortSignal.timeout(deadline.left() - (hasClaude ? CLAUDE_RESERVE_MS : 0)),
        ThinkingLevel.LOW,
      );
      return { data: validateAnalysis(raw), engine: GEMINI_MODEL };
    } catch (err) {
      lastError = (err as Error).message;
      console.warn(`[ai] Gemini 영상 분석 시도 ${attempt + 1} 실패:`, lastError.slice(0, 300));
      if (noteGeminiError(err)) break; // 한도 초과면 재시도하지 않고 바로 Claude
    }
  }
  if (hasClaude && deadline.canTry()) {
    try {
      return await analyzeFramesWithClaude(video.bytes, deadline);
    } catch (err) {
      console.warn("[ai] Claude 프레임 분석 실패:", (err as Error).message.slice(0, 300));
      lastError = lastError ? `${friendly(lastError)} / Claude 폴백도 실패: ${(err as Error).message.slice(0, 120)}` : (err as Error).message;
      throw new AiError(lastError);
    }
  }
  throw new AiError(friendly(lastError));
}

async function analyzeFramesWithClaude(bytes: Buffer, deadline: Deadline): Promise<{ data: VideoAnalysis; engine: string }> {
  const frames = await extractFrames(bytes);
  if (frames.length === 0) throw new Error("영상에서 프레임을 뽑지 못했습니다");
  const duration = frames.length / FRAME_FPS;
  const content: ClaudeContent = [
    { type: "text", text: `아래는 한 영상에서 ${1 / FRAME_FPS}초 간격으로 뽑은 프레임 ${frames.length}장이다. 각 이미지 앞의 t는 영상 시작 기준 초다. 영상 길이는 약 ${duration}초다.` },
    ...frames.flatMap((f) => [
      { type: "text" as const, text: `t=${f.t.toFixed(1)}s` },
      { type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data: f.jpegBase64 } },
    ]),
    { type: "text", text: `${ANALYSIS_PROMPT}\n프레임 사이(${1 / FRAME_FPS}초)의 동작은 보이지 않으므로, 프레임 간격 때문에 판단할 수 없는 점은 limitations에 적는다.` },
  ];
  let lastError = "";
  for (let attempt = 0; attempt < 2 && deadline.canTry(); attempt++) {
    try {
      const data = validateAnalysis(await claudeJson(content, ANALYSIS_SCHEMA, deadline.signal()), duration + 1);
      return { data, engine: `${CLAUDE_MODEL} (Gemini 대신 프레임 ${frames.length}장 분석)` };
    } catch (err) {
      lastError = (err as Error).message;
      console.warn(`[ai] Claude 프레임 분석 시도 ${attempt + 1} 실패:`, lastError.slice(0, 300));
    }
  }
  throw new Error(lastError || "시간 안에 분석을 끝내지 못했습니다");
}

/** e2e 전용. 화면에는 엔진이 '테스트 모드'로 표시된다 */
const TEST_ANALYSIS: VideoAnalysis = {
  pitches: [
    { start: 0.5, end: 2.5, setup: "세트포지션", armSlot: "스리쿼터", note: "테스트 구간 1" },
    { start: 3, end: 5, setup: "세트포지션", armSlot: "스리쿼터", note: "테스트 구간 2" },
  ],
  delivery: { summary: "테스트 모드 결과", evidence: [{ start: 0.5, end: 2.5 }] },
  weightTransfer: { rating: "안정", summary: "테스트 모드 결과", evidence: [{ start: 1.5, end: 2.5 }] },
  consistency: { rating: "높음", summary: "테스트 모드 결과", evidence: [{ start: 0.5, end: 5 }] },
  limitations: ["테스트 모드: 실제 분석이 아님"],
};
