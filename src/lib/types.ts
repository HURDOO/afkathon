// 기록원·선수·스카우트 화면이 공유하는 데이터 계약.

export type Runners = "없음" | "1루" | "2루" | "3루" | "1·2루" | "1·3루" | "2·3루" | "만루";
export type ResultType = "K" | "BB" | "HIT" | "OUT";
export type Source = "recorder" | "player"; // 기록원 확인 / 선수 업로드

export type Pitcher = {
  id: string;
  name: string;
  hand: "우투" | "좌투";
  age: number;
  note: string; // 지원서 한 줄 (전 소속 등)
};

export type Game = {
  id: string;
  date: string; // YYYY-MM-DD
  opponent: string;
  pitcherId: string;
  video: { src: string; source: Source; label: string } | null;
};

export type PlateAppearance = {
  id: string;
  gameId: string;
  pitcherId: string;
  inning: number;
  half: "초" | "말";
  outs: 0 | 1 | 2;
  runners: Runners;
  batter: string;
  result: ResultType;
  detail: string; // "헛스윙 삼진" 처럼 사람이 읽는 결과
  videoTime: number | null; // 초. null이면 영상 미연결
  source: Source;
};

/** 기록원 입력 한 줄을 구조화한 결과 (AI 또는 규칙 파서). */
export type ParsedRecord = Pick<
  PlateAppearance,
  "inning" | "half" | "outs" | "runners" | "batter" | "result" | "detail"
>;

export const RESULT_LABEL: Record<ResultType, string> = {
  K: "삼진",
  BB: "볼넷",
  HIT: "안타",
  OUT: "범타",
};

export const RUNNERS: Runners[] = ["없음", "1루", "2루", "3루", "1·2루", "1·3루", "2·3루", "만루"];

export const hasRunners = (r: Runners) => r !== "없음";
export const isScoringPosition = (r: Runners) => r !== "없음" && r !== "1루";

export function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
