import { CONSISTENCY_SCORE, STABILITY_SCORE, type SavedAnalysis, type Segment } from "./analysis";
import { describeRequired, PREFS, type Criteria, type PrefKey } from "./criteria";
import { fmt, computeMetrics } from "./metrics";
import type { Metrics, Player } from "./types";

// 필수 조건 필터 · 지표 · 가중치 점수 · 순위는 전부 코드가 한다. 같은 입력 → 같은 결과.

export interface PrefResult {
  key: PrefKey;
  label: string;
  weight: number;
  source: "공식 기록" | "영상 분석";
  basis: string;
  /** 0~100. 데이터가 없으면 null(미측정) — 점수를 매기지 않는다 */
  score: number | null;
  /** 화면 표시용 값. 예: "BB/9 1.78 (30.1이닝)" */
  value: string;
  evidence: (Segment & { analysisId: string; videoSrc: string })[];
}

export interface Evaluation {
  rank: number;
  playerId: string;
  name: string;
  school: string;
  grade: number;
  throws: "R" | "L";
  sourceUrl: string;
  metrics: Metrics;
  required: { label: string; met: boolean }[];
  prefs: PrefResult[];
  /** 측정된 선호 조건만으로 가중 평균 (0~100). 측정된 항목이 없으면 null */
  score: number | null;
  /** 가중치 중 실제로 측정된 비율 (0~100) */
  coverage: number;
  /** 추천 사유를 다시 쓸지 판단하는 지문. 계산 결과가 같으면 같다 */
  fingerprint: string;
}

export interface Recommendation {
  ranked: Evaluation[];
  /** 필수 조건은 맞지만 표본(이닝)이 모자라 기본 추천에서 뺀 선수 수 */
  excludedSmallSample: number;
  eligibleBeforeSample: number;
  totalPlayers: number;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

export function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

function passesRequired(p: Player, c: Criteria["required"]) {
  if (c.minGrade && p.grade < c.minGrade) return false;
  if (c.maxGrade && p.grade > c.maxGrade) return false;
  if (c.throws && p.throws !== c.throws) return false;
  return true;
}

/** 표본 안에서 순위 기반 백분위 (0~100). 동률은 반으로 나눈다 */
function percentile(value: number, all: number[], better: "low" | "high") {
  if (all.length <= 1) return 100;
  let worse = 0;
  let equal = 0;
  for (const v of all) {
    if (v === value) equal++;
    else if (better === "high" ? v < value : v > value) worse++;
  }
  return ((worse + (equal - 1) / 2) / (all.length - 1)) * 100;
}

/** 선수별 최신 영상 분석 (createdAt 기준) */
export function latestAnalysisByPlayer(analyses: SavedAnalysis[]) {
  const map = new Map<string, SavedAnalysis>();
  for (const a of analyses) {
    const prev = map.get(a.playerId);
    if (!prev || prev.createdAt < a.createdAt) map.set(a.playerId, a);
  }
  return map;
}

export function recommend(players: Player[], criteria: Criteria, analyses: SavedAnalysis[], limit = 10): Recommendation {
  const req = criteria.required;
  const eligible = players.filter((p) => passesRequired(p, req));
  const minOuts = Math.round(req.minInnings * 3);
  const pool = eligible.filter((p) => p.outs >= minOuts);
  const metrics = new Map(pool.map((p) => [p.id, computeMetrics(p)]));
  const latest = latestAnalysisByPlayer(analyses);
  const requiredLabels = describeRequired(req);

  const evals = pool.map((p) => {
    const m = metrics.get(p.id)!;
    const prefs: PrefResult[] = criteria.preferences.map(({ key, weight }) => {
      const def = PREFS[key];
      if (def.source === "official") {
        const metric = def.metric!;
        const v = m[metric];
        const all = pool.map((q) => metrics.get(q.id)![metric]).filter((x): x is number => x !== null);
        const label = metric === "kbb" ? "K/BB" : metric === "bb9" ? "BB/9" : metric === "k9" ? "K/9" : metric.toUpperCase();
        return {
          key, label: def.label, weight, source: "공식 기록" as const, basis: def.basis,
          score: v === null ? null : round1(percentile(v, all, def.better!)),
          value: v === null ? `${label} 계산 불가` : `${label} ${fmt(v)} (${m.inningsLabel}이닝)`,
          evidence: [],
        };
      }
      const a = latest.get(p.id);
      const block = a ? (key === "delivery_consistency" ? a.result.consistency : a.result.weightTransfer) : null;
      const score = block ? (key === "delivery_consistency" ? CONSISTENCY_SCORE : STABILITY_SCORE)[block.rating] ?? null : null;
      return {
        key, label: def.label, weight, source: "영상 분석" as const, basis: def.basis,
        score,
        value: block ? `${block.rating} — ${block.summary}` : "영상 분석 없음",
        evidence: block && a ? block.evidence.map((s) => ({ ...s, analysisId: a.id, videoSrc: a.videoSrc })) : [],
      };
    });
    const measured = prefs.filter((x) => x.score !== null);
    const measuredWeight = measured.reduce((s, x) => s + x.weight, 0);
    const totalWeight = prefs.reduce((s, x) => s + x.weight, 0);
    const score = measuredWeight > 0 ? round1(measured.reduce((s, x) => s + x.score! * x.weight, 0) / measuredWeight) : null;
    const ev: Evaluation = {
      rank: 0, playerId: p.id, name: p.name, school: p.school, grade: p.grade, throws: p.throws, sourceUrl: p.sourceUrl,
      metrics: m,
      required: requiredLabels.map((label) => ({ label, met: true })),
      prefs, score,
      coverage: totalWeight ? Math.round((measuredWeight / totalWeight) * 100) : 0,
      fingerprint: "",
    };
    ev.fingerprint = hash(JSON.stringify([p.id, score, prefs.map((x) => [x.key, x.weight, x.score, x.value])]));
    return ev;
  });

  evals.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.metrics.innings - a.metrics.innings || a.name.localeCompare(b.name, "ko"));
  const ranked = evals.slice(0, limit).map((e, i) => ({ ...e, rank: i + 1 }));
  return { ranked, excludedSmallSample: eligible.length - pool.length, eligibleBeforeSample: eligible.length, totalPlayers: players.length };
}

/** 이전 결과 대비 변화 (STEP 3 강조 표시용) */
export interface RankChange {
  playerId: string;
  name: string;
  before: number | null; // 이전 순위 (없었으면 null)
  after: number | null; // 새 순위 (빠졌으면 null)
  scoreBefore: number | null;
  scoreAfter: number | null;
  reasonChanged: boolean;
}

export function diffRankings(
  before: { playerId: string; name: string; rank: number; score: number | null; fingerprint: string }[],
  after: { playerId: string; name: string; rank: number; score: number | null; fingerprint: string }[],
): RankChange[] {
  const b = new Map(before.map((e) => [e.playerId, e]));
  const a = new Map(after.map((e) => [e.playerId, e]));
  const ids = [...new Set([...after.map((e) => e.playerId), ...before.map((e) => e.playerId)])];
  return ids.map((id) => {
    const x = b.get(id), y = a.get(id);
    return {
      playerId: id, name: (y ?? x)!.name,
      before: x?.rank ?? null, after: y?.rank ?? null,
      scoreBefore: x?.score ?? null, scoreAfter: y?.score ?? null,
      reasonChanged: !!x && !!y && x.fingerprint !== y.fingerprint,
    };
  });
}
