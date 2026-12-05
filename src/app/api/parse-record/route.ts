import { CLAUDE_MODEL, getClaude } from "@/lib/claude";
import { GEMINI_MODEL, getGemini } from "@/lib/gemini";
import { isGeminiCoolingDown, noteGeminiError } from "@/lib/gemini-cooldown";
import { parseRecordByRule } from "@/lib/parse-rule";
import { RUNNERS, type ParsedRecord } from "@/lib/types";

// 순서: Gemini → (실패 시) Claude → (실패 시) 규칙 파서.
// Gemini가 레이트리밋(429)·과부하(503)를 내면 5분 동안 Gemini를 건너뛰고 바로 Claude를 쓴다.

const SCHEMA = {
  type: "object",
  properties: {
    inning: { type: "integer" },
    half: { type: "string", enum: ["초", "말"] },
    outs: { type: "integer", enum: [0, 1, 2] },
    runners: { type: "string", enum: RUNNERS },
    batter: { type: "string", description: "타순과 이름. 없으면 빈 문자열" },
    result: { type: "string", enum: ["K", "BB", "HIT", "OUT"] },
    detail: { type: "string", description: "예: 헛스윙 삼진, 볼넷, 좌전 안타, 유격수 땅볼" },
  },
  required: ["inning", "half", "outs", "runners", "batter", "result", "detail"],
  additionalProperties: false,
};

const PROMPT = `너는 한국 아마추어 야구 기록원 보조다. 기록원이 말한 한 타석을 JSON으로 구조화한다.
- 무사=0, 1사=1, 2사=2 아웃. 말하지 않은 값은 inning 1, half "초", outs 0, runners "없음".
- 결과: 삼진 K, 볼넷·몸에 맞는 공 BB, 안타·장타·홈런 HIT, 나머지 아웃 OUT.
- 말하지 않은 사실을 지어내지 않는다.
기록: `;

type Engine = "gemini" | "claude" | "rule";

export async function POST(req: Request) {
  const { text } = (await req.json().catch(() => ({}))) as { text?: string };
  if (!text?.trim()) return Response.json({ error: "기록 문장을 입력해 주세요." }, { status: 400 });

  // e2e·CI용: 실제 AI를 부르지 않고 규칙 파서만 사용
  if (process.env.AI_DISABLED === "1") return respond(parseRecordByRule(text), "rule");

  if (!isGeminiCoolingDown()) {
    try {
      return respond(await askGemini(text), "gemini");
    } catch (err) {
      if (noteGeminiError(err)) console.warn("[parse-record] Gemini 레이트리밋, 5분간 Claude 사용");
      else console.warn("[parse-record] Gemini 실패:", (err as Error).message);
    }
  }

  try {
    return respond(await askClaude(text), "claude");
  } catch (err) {
    console.warn("[parse-record] Claude 실패, 규칙 파서 사용:", (err as Error).message);
    return respond(parseRecordByRule(text), "rule");
  }
}

function respond(record: ParsedRecord, engine: Engine) {
  return Response.json({ record, engine });
}

async function askGemini(text: string): Promise<ParsedRecord> {
  const res = await getGemini().models.generateContent({
    model: GEMINI_MODEL,
    contents: PROMPT + text,
    config: { responseMimeType: "application/json", responseJsonSchema: SCHEMA, temperature: 0 },
  });
  return JSON.parse(res.text ?? "") as ParsedRecord;
}

async function askClaude(text: string): Promise<ParsedRecord> {
  const res = await getClaude().beta.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: 2048,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default", // 안전 분류기가 거절하면 서버가 다른 모델로 자동 재시도
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    messages: [{ role: "user", content: PROMPT + text }],
  });
  if (res.stop_reason === "refusal") throw new Error("Claude refused");
  const block = res.content.find((b) => b.type === "text");
  if (!block || block.type !== "text") throw new Error("Claude returned no text");
  return JSON.parse(block.text) as ParsedRecord;
}
