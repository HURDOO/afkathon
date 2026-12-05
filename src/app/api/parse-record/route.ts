import { CLAUDE_MODEL, getClaude } from "@/lib/claude";
import { GEMINI_MODEL, getGemini } from "@/lib/gemini";
import { isGeminiCoolingDown, noteGeminiError } from "@/lib/gemini-cooldown";
import { PARSE_SCHEMA, buildPrompt, parseEventsByRule, type ParseContext, type ParsedEvent } from "@/lib/record-parse";

// 순서: Gemini → (실패 시) Claude → (실패 시) 규칙 파서.
// Gemini가 레이트리밋(429)·과부하(503)를 내면 5분 동안 Gemini를 건너뛰고 바로 Claude를 쓴다.

type Engine = "gemini" | "claude" | "rule";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { text?: string; context?: ParseContext };
  const text = body.text?.trim();
  const context = body.context;
  if (!text || !context) return Response.json({ error: "기록 문장을 입력해 주세요." }, { status: 400 });

  // e2e·CI용: 실제 AI를 부르지 않고 규칙 파서만 사용
  if (process.env.AI_DISABLED === "1") return respond(parseEventsByRule(text, context), "rule");

  const prompt = buildPrompt(text, context);
  if (!isGeminiCoolingDown()) {
    try {
      return respond(await askGemini(prompt), "gemini");
    } catch (err) {
      if (noteGeminiError(err)) console.warn("[parse-record] Gemini 레이트리밋, 5분간 Claude 사용");
      else console.warn("[parse-record] Gemini 실패:", (err as Error).message);
    }
  }

  try {
    return respond(await askClaude(prompt), "claude");
  } catch (err) {
    console.warn("[parse-record] Claude 실패, 규칙 파서 사용:", (err as Error).message);
    return respond(parseEventsByRule(text, context), "rule");
  }
}

function respond(events: ParsedEvent[], engine: Engine) {
  return Response.json({ events, engine });
}

async function askGemini(prompt: string): Promise<ParsedEvent[]> {
  const res = await getGemini().models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: { responseMimeType: "application/json", responseJsonSchema: PARSE_SCHEMA, temperature: 0 },
  });
  return (JSON.parse(res.text ?? "") as { events: ParsedEvent[] }).events;
}

async function askClaude(prompt: string): Promise<ParsedEvent[]> {
  const res = await getClaude().beta.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: 4096,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default", // 안전 분류기가 거절하면 서버가 다른 모델로 자동 재시도
    output_config: { effort: "low", format: { type: "json_schema", schema: PARSE_SCHEMA } },
    messages: [{ role: "user", content: prompt }],
  });
  if (res.stop_reason === "refusal") throw new Error("Claude refused");
  const block = res.content.find((b) => b.type === "text");
  if (!block || block.type !== "text") throw new Error("Claude returned no text");
  return (JSON.parse(block.text) as { events: ParsedEvent[] }).events;
}
