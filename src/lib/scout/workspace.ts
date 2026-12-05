"use client";
import { useSyncExternalStore } from "react";
import type { SavedAnalysis } from "./analysis";
import type { Criteria } from "./criteria";
import { fetchWithin, MAX_WAIT } from "./limits";
import type { Evaluation, Recommendation } from "./recommend";

// 스카우터 작업공간: 저장된 조건·영상 분석·발송 기록·관심 선수.
// 로그인이 없으므로 브라우저에 보관하고, 서버에 Supabase가 설정돼 있으면 서버에도 같이 저장한다.

export interface Snapshot {
  at: string;
  recommendation: Recommendation;
  reasons: Record<string, string>; // playerId → 사유
  reasonError: string | null;
}

export interface SavedCondition {
  id: string;
  text: string;
  criteria: Criteria;
  createdAt: string;
  current: Snapshot;
  /** 마지막 자동 재평가 직전 결과 (변화 강조용) */
  previous: Snapshot | null;
  /** 재평가를 부른 사건 */
  trigger: string | null;
}

export interface MailLogEntry {
  id: string;
  at: string;
  to: string;
  status: "sent" | "failed" | "skipped_duplicate" | "test_mode";
  detail: string;
  digest: string;
  players: string[];
}

export interface Workspace {
  conditions: SavedCondition[];
  analyses: SavedAnalysis[];
  mailLog: MailLogEntry[];
  watchlist: string[];
}

const KEY = "afk-scout-workspace-v1";
const EMPTY: Workspace = { conditions: [], analyses: [], mailLog: [], watchlist: [] };
let cache: Workspace | null = null;
const listeners = new Set<() => void>();

function read(): Workspace {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    cache = raw ? { ...EMPTY, ...(JSON.parse(raw) as Workspace) } : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

export function updateWorkspace(fn: (w: Workspace) => Workspace) {
  cache = fn(read());
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* 저장 공간이 없어도 현재 탭에서는 계속 동작 */
  }
  listeners.forEach((l) => l());
}

export const getWorkspace = read;

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

/** 서버 렌더링 중에는 빈 작업공간, 하이드레이션 뒤 실제 값 */
export function useWorkspace(): Workspace {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** 사유 캐시: 지문(fingerprint) → 사유. 계산 결과가 같은 선수는 사유를 다시 쓰지 않는다 */
export function reasonCache(s: Snapshot | null): Record<string, string> {
  if (!s) return {};
  const out: Record<string, string> = {};
  for (const e of s.recommendation.ranked) if (s.reasons[e.playerId]) out[e.fingerprint] = s.reasons[e.playerId];
  return out;
}

export interface RecommendResponse {
  criteria: Criteria;
  recommendation: Recommendation;
  reasons: Record<string, string>;
  reasonEngine: string;
  reasonError: string | null;
  error?: string;
}

export async function fetchRecommendation(query: string, criteria: Criteria, analyses: SavedAnalysis[], cachedReasons: Record<string, string>, maxSec: number = MAX_WAIT.recommend): Promise<RecommendResponse> {
  const res = await fetchWithin(
    "/api/scout/recommend",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, criteria, analyses, cachedReasons }) },
    maxSec,
  );
  const data = (await res.json()) as RecommendResponse;
  if (!res.ok) throw new Error(data.error ?? `추천 계산 실패 (HTTP ${res.status})`);
  return data;
}

/** 새 영상 분석이 저장되면 저장된 조건을 모두 다시 평가한다 */
export async function reevaluateAll(trigger: string, onProgress?: (done: number, total: number) => void) {
  const w = read();
  let done = 0;
  for (const c of w.conditions) {
    const r = await fetchRecommendation(c.text, c.criteria, read().analyses, reasonCache(c.current), MAX_WAIT.reevaluatePerCondition);
    const snap: Snapshot = { at: new Date().toISOString(), recommendation: r.recommendation, reasons: r.reasons, reasonError: r.reasonError };
    updateWorkspace((x) => ({
      ...x,
      conditions: x.conditions.map((y) => (y.id === c.id ? { ...y, previous: y.current, current: snap, trigger } : y)),
    }));
    onProgress?.(++done, w.conditions.length);
  }
}

export const unmeasured = (e: Evaluation) => e.prefs.filter((p) => p.score === null).map((p) => p.label);
