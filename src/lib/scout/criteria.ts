import type { Throws } from "./types";

/** 기본 추천의 최소 표본(이닝). 이보다 적게 던진 투수는 기본 추천에서 뺀다 */
export const DEFAULT_MIN_INNINGS = 10;

export const PREF_KEYS = ["control", "strikeout", "command", "run_prevention", "traffic", "delivery_consistency", "delivery_stability"] as const;
export type PrefKey = (typeof PREF_KEYS)[number];

export const PREFS: Record<PrefKey, { label: string; source: "official" | "video"; metric?: "bb9" | "k9" | "kbb" | "era" | "whip"; better?: "low" | "high"; basis: string }> = {
  control: { label: "제구력", source: "official", metric: "bb9", better: "low", basis: "BB/9 (낮을수록 좋음)" },
  strikeout: { label: "탈삼진 능력", source: "official", metric: "k9", better: "high", basis: "K/9 (높을수록 좋음)" },
  command: { label: "삼진/볼넷 비율", source: "official", metric: "kbb", better: "high", basis: "K/BB (높을수록 좋음)" },
  run_prevention: { label: "실점 억제", source: "official", metric: "era", better: "low", basis: "ERA (낮을수록 좋음)" },
  traffic: { label: "출루 허용 억제", source: "official", metric: "whip", better: "low", basis: "WHIP (낮을수록 좋음)" },
  delivery_consistency: { label: "투구폼 일관성", source: "video", basis: "영상 분석: 장면 간 동작 일관성" },
  delivery_stability: { label: "중심 이동·착지 안정성", source: "video", basis: "영상 분석: 중심 이동과 착지" },
};

export interface Criteria {
  required: {
    minGrade: number | null;
    maxGrade: number | null;
    throws: Throws | null;
    minInnings: number;
  };
  /** 가중치는 합이 100이 되도록 정규화해서 쓴다 */
  preferences: { key: PrefKey; weight: number }[];
  /** 사람이 읽는 한 줄 요약 */
  summary: string;
}

/** 선호 조건을 말하지 않았을 때 쓰는 기본 가중치 */
export const DEFAULT_PREFERENCES: { key: PrefKey; weight: number }[] = [
  { key: "control", weight: 35 },
  { key: "strikeout", weight: 35 },
  { key: "run_prevention", weight: 30 },
];

export const DEMO_QUERY = "고교 2학년 이하 우완 투수 중 제구력과 탈삼진 능력이 좋고 투구폼이 안정적인 선수";

/** LLM 출력 검증. 형식이 틀리면 이유와 함께 throw */
export function validateCriteria(raw: unknown): Criteria {
  const fail = (why: string): never => {
    throw new Error(`조건 JSON 검증 실패: ${why}`);
  };
  if (!raw || typeof raw !== "object") fail("객체가 아님");
  const o = raw as Record<string, unknown>;
  const r = o.required as Record<string, unknown> | undefined;
  if (!r || typeof r !== "object") fail("required 없음");
  const grade = (v: unknown, k: string) => {
    if (v === null || v === undefined) return null;
    if (!Number.isInteger(v) || (v as number) < 1 || (v as number) > 3) fail(`${k}는 1~3 또는 null`);
    return v as number;
  };
  const minGrade = grade(r!.minGrade, "minGrade");
  const maxGrade = grade(r!.maxGrade, "maxGrade");
  if (minGrade && maxGrade && minGrade > maxGrade) fail("minGrade > maxGrade");
  const throws = r!.throws ?? null;
  if (throws !== null && throws !== "R" && throws !== "L") fail("throws는 R, L, null");
  const minInningsRaw = r!.minInnings ?? DEFAULT_MIN_INNINGS;
  if (typeof minInningsRaw !== "number" || minInningsRaw < 0 || minInningsRaw > 200) fail("minInnings 범위 오류");
  const prefs = o.preferences;
  if (!Array.isArray(prefs)) fail("preferences가 배열이 아님");
  const seen = new Set<string>();
  const preferences = (prefs as unknown[]).map((p) => {
    const q = p as Record<string, unknown>;
    if (!PREF_KEYS.includes(q?.key as PrefKey)) fail(`알 수 없는 선호 조건 ${String(q?.key)}`);
    if (seen.has(q.key as string)) fail(`선호 조건 중복 ${String(q.key)}`);
    seen.add(q.key as string);
    if (typeof q.weight !== "number" || !(q.weight > 0)) fail(`${String(q.key)} 가중치는 양수`);
    return { key: q.key as PrefKey, weight: q.weight as number };
  });
  let summary = typeof o.summary === "string" ? o.summary : "";
  // 문장에 선호 조건이 없으면(예: "2학년 좌완 투수") 기본 가중치로 순위를 낸다. 화면에 그렇게 적는다
  if (preferences.length === 0) {
    preferences.push(...DEFAULT_PREFERENCES);
    summary = `${summary ? summary + " " : ""}(선호 조건이 없어 기본 가중치 적용: 제구력·탈삼진·실점 억제)`;
  }
  return { required: { minGrade, maxGrade, throws: throws as Throws | null, minInnings: minInningsRaw as number }, preferences: normalizeWeights(preferences), summary };
}

/** 가중치 합을 100으로 맞춘다 (정수, 반올림 오차는 첫 항목에 더함) */
export function normalizeWeights(prefs: { key: PrefKey; weight: number }[]) {
  const total = prefs.reduce((s, p) => s + p.weight, 0);
  if (total <= 0) return prefs;
  const out = prefs.map((p) => ({ key: p.key, weight: Math.round((p.weight / total) * 100) }));
  const diff = 100 - out.reduce((s, p) => s + p.weight, 0);
  if (out.length) out[0].weight += diff;
  return out;
}

export function describeRequired(c: Criteria["required"]): string[] {
  const out: string[] = [];
  if (c.minGrade && c.maxGrade) out.push(c.minGrade === c.maxGrade ? `고교 ${c.minGrade}학년` : `고교 ${c.minGrade}~${c.maxGrade}학년`);
  else if (c.maxGrade) out.push(`고교 ${c.maxGrade}학년 이하`);
  else if (c.minGrade) out.push(`고교 ${c.minGrade}학년 이상`);
  if (c.throws) out.push(c.throws === "R" ? "우완" : "좌완");
  out.push(`${c.minInnings}이닝 이상 투구`);
  return out;
}
