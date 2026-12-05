import { ApiError } from "@google/genai";

// Gemini가 레이트리밋(429)·과부하(503)를 내면 5분 동안 건너뛴다.
// 상태는 서버 인스턴스 메모리에만 있다 (서버리스 인스턴스끼리는 공유되지 않음).
export const GEMINI_COOLDOWN_MS = 5 * 60_000;
let cooldownUntil = 0;

export const isGeminiCoolingDown = (now = Date.now()) => now < cooldownUntil;

/** Gemini 오류를 기록하고, 쿨다운이 시작됐으면 true */
export function noteGeminiError(err: unknown, now = Date.now()): boolean {
  if (err instanceof ApiError && (err.status === 429 || err.status === 503)) {
    cooldownUntil = now + GEMINI_COOLDOWN_MS;
    return true;
  }
  return false;
}
