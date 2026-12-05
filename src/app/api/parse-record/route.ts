import { GEMINI_MODEL, getGemini } from "@/lib/gemini";
import { parseRecordByRule } from "@/lib/parse-rule";
import { RUNNERS, type ParsedRecord } from "@/lib/types";

const SCHEMA = {
  type: "object",
  properties: {
    inning: { type: "integer", minimum: 1, maximum: 15 },
    half: { type: "string", enum: ["초", "말"] },
    outs: { type: "integer", enum: [0, 1, 2] },
    runners: { type: "string", enum: RUNNERS },
    batter: { type: "string", description: "타순과 이름. 없으면 빈 문자열" },
    result: { type: "string", enum: ["K", "BB", "HIT", "OUT"] },
    detail: { type: "string", description: "예: 헛스윙 삼진, 볼넷, 좌전 안타, 유격수 땅볼" },
  },
  required: ["inning", "half", "outs", "runners", "batter", "result", "detail"],
};

const PROMPT = `너는 한국 아마추어 야구 기록원 보조다. 기록원이 말한 한 타석을 JSON으로 구조화한다.
- 무사=0, 1사=1, 2사=2 아웃. 말하지 않은 값은 inning 1, half "초", outs 0, runners "없음".
- 결과: 삼진 K, 볼넷·몸에 맞는 공 BB, 안타·장타·홈런 HIT, 나머지 아웃 OUT.
- 말하지 않은 사실을 지어내지 않는다.
기록: `;

export async function POST(req: Request) {
  const { text } = (await req.json().catch(() => ({}))) as { text?: string };
  if (!text?.trim()) return Response.json({ error: "기록 문장을 입력해 주세요." }, { status: 400 });

  try {
    const record = await askGemini(text).catch(() => askGemini(text)); // 일시 과부하(503) 대비 1회 재시도
    return Response.json({ record, engine: "gemini" });
  } catch (err) {
    // 키가 없거나 호출 실패 시에도 데모가 멈추지 않도록 규칙 파서로 대체.
    console.warn("[parse-record] Gemini 실패, 규칙 파서 사용:", (err as Error).message);
    return Response.json({ record: parseRecordByRule(text), engine: "rule" });
  }
}

async function askGemini(text: string): Promise<ParsedRecord> {
  const res = await getGemini().models.generateContent({
    model: GEMINI_MODEL,
    contents: PROMPT + text,
    config: { responseMimeType: "application/json", responseJsonSchema: SCHEMA, temperature: 0 },
  });
  return JSON.parse(res.text ?? "") as ParsedRecord;
}
