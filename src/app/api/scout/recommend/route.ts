import type { SavedAnalysis } from "@/lib/scout/analysis";
import { validateCriteria } from "@/lib/scout/criteria";
import { loadPlayers } from "@/lib/scout/data";
import { friendly, writeReasons } from "@/lib/scout/ai";
import { recommend } from "@/lib/scout/recommend";

// 필터·점수·순위는 코드(recommend), 사유 문장만 AI(writeReasons).
// cachedReasons: 계산 결과 지문이 같은 선수는 예전 사유를 그대로 쓴다 → 바뀐 선수만 다시 쓴다.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    query?: string;
    criteria?: unknown;
    analyses?: SavedAnalysis[];
    cachedReasons?: Record<string, string>;
  };
  let criteria;
  try {
    criteria = validateCriteria(body.criteria);
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
  const { players } = await loadPlayers();
  const ids = new Set(players.map((p) => p.id));
  const analyses = (body.analyses ?? []).filter((a) => ids.has(a.playerId));
  const rec = recommend(players, criteria, analyses);

  const cached = body.cachedReasons ?? {};
  const reasons: Record<string, string> = {};
  const todo = rec.ranked.filter((e) => {
    const hit = cached[e.fingerprint];
    if (hit) reasons[e.playerId] = hit;
    return !hit;
  });
  let reasonEngine = "이전 사유 재사용";
  let reasonError: string | null = null;
  if (todo.length) {
    try {
      const r = await writeReasons(body.query ?? criteria.summary, todo);
      Object.assign(reasons, r.data);
      reasonEngine = r.engine;
    } catch (err) {
      console.warn("[recommend] 사유 생성 실패:", (err as Error).message);
      reasonError = `AI가 추천 사유를 쓰지 못했습니다 (${friendly((err as Error).message)}). 순위·점수·근거는 코드가 계산한 그대로이니 그대로 보셔도 됩니다.`;
    }
  }
  return Response.json({ criteria, recommendation: rec, reasons, reasonEngine, reasonError });
}
