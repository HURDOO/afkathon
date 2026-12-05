import { normalizeCriteria } from "../../../../../public/scoutline/lib/scouting.mjs";
import { scoutingBrief } from "@/lib/scoutline/scouting-ai.mjs";

// Scoutline 상위 후보 AI 브리핑. 검색은 브라우저에서 하므로 상위 후보만 받아 근거로 쓴다.
type Candidate = { player: Record<string, unknown>; score: number | null; coverage: number | null; reasons: string[]; missing: string[] };

const strings = (value: unknown) => (Array.isArray(value) ? value.slice(0, 8).map((item) => String(item).slice(0, 200)) : []);

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { query?: unknown; criteria?: unknown; results?: unknown };
  const query = typeof body.query === "string" ? body.query.trim().slice(0, 500) : "";
  if (!query || !body.criteria || !Array.isArray(body.results)) {
    return Response.json({ error: "브리핑할 검색 조건과 결과가 필요합니다." }, { status: 400 });
  }
  const criteria = normalizeCriteria(body.criteria);
  const results: Candidate[] = (body.results as Candidate[]).slice(0, 5).flatMap((item) => {
    const p = item?.player as Record<string, unknown> | undefined;
    if (!p || typeof p.id !== "string") return [];
    return [{
      player: { id: p.id, name: String(p.name).slice(0, 40), school: String(p.school).slice(0, 40), grade: p.grade, hand: p.hand, records: p.records },
      score: typeof item.score === "number" ? item.score : null,
      coverage: typeof item.coverage === "number" ? item.coverage : null,
      reasons: strings(item.reasons),
      missing: strings(item.missing),
    }];
  });
  return Response.json({ brief: await scoutingBrief(query, criteria, results) });
}
