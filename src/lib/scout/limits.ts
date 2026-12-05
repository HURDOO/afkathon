// 화면에 보여 주는 최대 대기 시간(초). 이 시간이 지나면 요청을 끊고 오류를 보여 준다.
// 심사 플로우 3단계 전체가 3분 안에 끝나야 해서 합계를 그 안으로 맞춘다.
export const MAX_WAIT = {
  criteria: 20,
  recommend: 30,
  analyze: 75,
  reevaluatePerCondition: 30,
  mail: 15,
} as const;

export interface Busy { label: string; maxSec: number }

/** maxSec 안에 응답이 없으면 중단하고 읽을 수 있는 오류를 던진다 */
export async function fetchWithin(url: string, init: RequestInit, maxSec: number): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(maxSec * 1000) });
  } catch (err) {
    if ((err as Error).name === "TimeoutError" || (err as Error).name === "AbortError") {
      throw new Error(`${maxSec}초 안에 끝나지 않아 중단했습니다. 잠시 뒤 다시 눌러 주세요.`);
    }
    throw new Error("서버에 연결하지 못했습니다. 네트워크를 확인하고 다시 눌러 주세요.");
  }
}
