import { friendly, parseCriteria } from "@/lib/scout/ai";

export async function POST(req: Request) {
  const { text } = (await req.json().catch(() => ({}))) as { text?: string };
  if (!text?.trim()) return Response.json({ error: "찾는 선수 조건을 문장으로 입력해 주세요." }, { status: 400 });
  try {
    const { data, engine } = await parseCriteria(text.trim().slice(0, 500));
    return Response.json({ criteria: data, engine });
  } catch (err) {
    console.warn("[criteria] 실패:", (err as Error).message);
    return Response.json({ error: `AI가 조건을 해석하지 못했습니다. ${friendly((err as Error).message)} 잠시 뒤 다시 눌러 주세요.` }, { status: 502 });
  }
}
