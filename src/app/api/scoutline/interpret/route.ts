import { interpretQuery } from "@/lib/scoutline/scouting-ai.mjs";

// Scoutline 자연어 조건 해석: Gemini → Claude 폴백 → 규칙 해석. 키는 서버에만 있다.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { query?: unknown };
  const query = typeof body.query === "string" ? body.query.trim().slice(0, 500) : "";
  if (!query) return Response.json({ error: "찾고 싶은 선수의 조건을 입력해 주세요." }, { status: 400 });
  return Response.json(await interpretQuery(query));
}
