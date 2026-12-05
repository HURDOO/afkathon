// 기록원·선수·스카우트 화면이 공유하는 데이터 계약.

export type Runners = "없음" | "1루" | "2루" | "3루" | "1·2루" | "1·3루" | "2·3루" | "만루";
export type ResultType = "K" | "BB" | "HIT" | "OUT";
export type Source = "official" | "recorder" | "player"; // 공식 기록·중계 / 기록원 확인 / 선수 업로드

export type SeasonLine = {
  year: number;
  games: number;
  wins: number;
  losses: number;
  era: number;
  innings: string; // 야구식 표기: "132.1" = 132⅓이닝
  strikeouts: number;
  walks: number;
  whip: number;
};

export type Pitcher = {
  id: string;
  name: string;
  school: string;
  backNumber: number;
  season: SeasonLine | null;
  recordUrl: string | null; // 공식 기록 페이지
};

export type Game = {
  id: string;
  date: string; // YYYY-MM-DD
  title: string; // 대회·라운드
  away: string;
  home: string;
  /** 경기 전체 중계 영상 (유튜브) */
  video: { youtubeId: string; source: Source; label: string } | null;
  recordUrl: string | null;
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

export const RESULT_LABEL: Record<ResultType, string> = {
  K: "삼진",
  BB: "볼넷",
  HIT: "안타",
  OUT: "범타",
};

export const RUNNERS: Runners[] = ["없음", "1루", "2루", "3루", "1·2루", "1·3루", "2·3루", "만루"];

export const hasRunners = (r: Runners) => r !== "없음";
export const isScoringPosition = (r: Runners) => r !== "없음" && r !== "1루";

/** 3725 → "1:02:05", 95 → "1:35" */
export function formatTime(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** "1:02:05", "62:05", "3725" → 초. 형식이 틀리면 null */
export function parseTime(v: string): number | null {
  const t = v.trim();
  if (/^\d+$/.test(t)) return Number(t);
  const parts = t.split(":");
  if (parts.length < 2 || parts.length > 3 || !parts.every((p) => /^\d+$/.test(p))) return null;
  if (parts.slice(1).some((p) => p.length > 2 || Number(p) >= 60)) return null;
  return parts.reduce((sum, p) => sum * 60 + Number(p), 0);
}

/** 야구식 이닝 표기 "132.1" → "132⅓" */
export function formatInningsText(innings: string) {
  const [full, rest] = innings.split(".");
  if (!rest || rest === "0") return full;
  return `${full === "0" ? "" : full}${rest === "1" ? "⅓" : "⅔"}`;
}
