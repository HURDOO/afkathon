// 영상 분석 결과 형식 (Gemini 출력 → 검증 → 저장)

export interface Segment { start: number; end: number }

export const SETUPS = ["와인드업", "세트포지션", "노와인드업", "판단 불가"] as const;
export const ARM_SLOTS = ["오버핸드", "스리쿼터", "사이드암", "언더핸드", "판단 불가"] as const;
export const STABILITY = ["안정", "보통", "불안정", "판단 불가"] as const;
export const CONSISTENCY = ["높음", "보통", "낮음", "판단 불가"] as const;

export interface VideoAnalysis {
  pitches: { start: number; end: number; setup: (typeof SETUPS)[number]; armSlot: (typeof ARM_SLOTS)[number]; note: string }[];
  delivery: { summary: string; evidence: Segment[] };
  weightTransfer: { rating: (typeof STABILITY)[number]; summary: string; evidence: Segment[] };
  consistency: { rating: (typeof CONSISTENCY)[number]; summary: string; evidence: Segment[] };
  limitations: string[];
}

/** 저장된 분석 (선수 프로필에 붙는다) */
export interface SavedAnalysis {
  id: string;
  videoId: string;
  videoSrc: string;
  videoTitle: string;
  playerId: string;
  playerName: string;
  createdAt: string;
  engine: string; // 실제로 분석한 모델 이름
  result: VideoAnalysis;
}

export const STABILITY_SCORE: Record<string, number | null> = { 안정: 100, 보통: 60, 불안정: 20, "판단 불가": null };
export const CONSISTENCY_SCORE: Record<string, number | null> = { 높음: 100, 보통: 60, 낮음: 20, "판단 불가": null };

export function validateAnalysis(raw: unknown, durationLimit = 3600): VideoAnalysis {
  const fail = (why: string): never => {
    throw new Error(`영상 분석 JSON 검증 실패: ${why}`);
  };
  const o = raw as Record<string, unknown>;
  if (!o || typeof o !== "object") fail("객체가 아님");
  const seg = (s: unknown, where: string): Segment => {
    const q = s as Record<string, unknown>;
    if (typeof q?.start !== "number" || typeof q?.end !== "number") fail(`${where} 구간 시각이 숫자가 아님`);
    const start = q.start as number, end = q.end as number;
    if (start < 0 || end <= start || end > durationLimit) fail(`${where} 구간 ${start}~${end} 범위 오류`);
    return { start, end };
  };
  const oneOf = <T extends readonly string[]>(v: unknown, list: T, where: string) => {
    if (!list.includes(v as string)) fail(`${where} 값 ${String(v)}`);
    return v as T[number];
  };
  const str = (v: unknown, where: string) => {
    if (typeof v !== "string") fail(`${where}가 문자열이 아님`);
    return v as string;
  };
  if (!Array.isArray(o.pitches)) fail("pitches가 배열이 아님");
  const pitches = (o.pitches as unknown[]).map((p, i) => {
    const q = p as Record<string, unknown>;
    return { ...seg(q, `pitches[${i}]`), setup: oneOf(q.setup, SETUPS, "setup"), armSlot: oneOf(q.armSlot, ARM_SLOTS, "armSlot"), note: str(q.note, "note") };
  });
  const block = (v: unknown, where: string) => {
    const q = v as Record<string, unknown>;
    if (!q || typeof q !== "object") fail(`${where} 없음`);
    if (!Array.isArray(q.evidence)) fail(`${where}.evidence가 배열이 아님`);
    return { summary: str(q.summary, `${where}.summary`), evidence: (q.evidence as unknown[]).map((s, i) => seg(s, `${where}.evidence[${i}]`)), rating: q.rating };
  };
  const d = block(o.delivery, "delivery");
  const w = block(o.weightTransfer, "weightTransfer");
  const c = block(o.consistency, "consistency");
  if (!Array.isArray(o.limitations)) fail("limitations가 배열이 아님");
  return {
    pitches,
    delivery: { summary: d.summary, evidence: d.evidence },
    weightTransfer: { summary: w.summary, evidence: w.evidence, rating: oneOf(w.rating, STABILITY, "weightTransfer.rating") },
    consistency: { summary: c.summary, evidence: c.evidence, rating: oneOf(c.rating, CONSISTENCY, "consistency.rating") },
    limitations: (o.limitations as unknown[]).map((l) => str(l, "limitations")),
  };
}
