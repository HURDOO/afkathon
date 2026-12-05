import type { GameEvent, LiveGame, RunnerMove } from "@/lib/game-sim";
import type { Game, PlateAppearance, Pitcher, ResultType } from "@/lib/types";
import { KBSA_GAME, KBSA_PITCHERS, KBSA_PLATE_APPEARANCES, type KbsaPlateAppearance } from "./kbsa-sample";

// 실제 고교야구 경기: 2026 봉황대기 16강 강릉고 1 : 2 충암고 (KBSA 기록·공식 중계, 사용 허락 받음).
// 원본 숫자는 kbsa-sample.ts에 있고, 여기서는 화면이 쓰는 형태로 바꾼다.

const toPitcher = (p: (typeof KBSA_PITCHERS)[number]): Pitcher => ({
  id: p.id,
  name: p.name,
  school: p.school,
  backNumber: p.backNumber,
  season: {
    year: p.season.year,
    games: p.season.games,
    wins: p.season.wins,
    losses: p.season.losses,
    era: p.season.era,
    innings: p.season.innings,
    strikeouts: p.season.strikeouts,
    walks: p.season.walks,
    whip: p.season.whip,
  },
  recordUrl: p.recordUrl,
});
const byName = (name: string) => KBSA_PITCHERS.find((p) => p.name === name)!;

/** 스카우트 비교 대상: 이 경기 승리투수와 패전투수 */
export const CANDIDATES: Pitcher[] = [toPitcher(byName("김지율")), toPitcher(byName("김민찬"))];

export const ALL_PITCHERS: Pitcher[] = [
  ...KBSA_PITCHERS.map(toPitcher),
  { id: "202207008487", name: "김승민", school: "충암고", backNumber: 36, season: null, recordUrl: null },
];
export const pitcherName = (id: string) => ALL_PITCHERS.find((p) => p.id === id)?.name ?? "투수";
const pitcherId = (name: string) => ALL_PITCHERS.find((p) => p.name === name)!.id;

export const GAMES: Game[] = [
  {
    id: KBSA_GAME.id,
    date: KBSA_GAME.date,
    title: KBSA_GAME.league,
    away: KBSA_GAME.away.school,
    home: KBSA_GAME.home.school,
    video: { youtubeId: KBSA_GAME.youtubeId, source: "official", label: "KBSA 공식 중계" },
    recordUrl: KBSA_GAME.recordUrl,
  },
];

// ── KBSA 기록 표기 → 화면 문구 ────────────────────────────────────────────
const DETAIL: Record<string, string> = {
  삼진: "삼진",
  "보크,삼진": "삼진",
  "낫아웃-": "스트라이크아웃 낫아웃",
  "4구": "볼넷",
  좌플: "좌익수 뜬공",
  중플: "중견수 뜬공",
  우플: "우익수 뜬공",
  유플: "유격수 뜬공",
  "2플": "2루수 뜬공",
  포파플: "포수 파울플라이",
  좌파플: "좌익수 파울플라이",
  "3파플": "3루수 파울플라이",
  "1땅": "1루수 땅볼",
  "2땅": "2루수 땅볼",
  "3땅": "3루수 땅볼",
  "폭투,2땅": "2루수 땅볼",
  "3직": "3루수 직선타",
  좌안: "좌전 안타",
  중안: "중전 안타",
  "중안,도루자": "중전 안타",
  우안: "우전 안타",
  우중안: "우중간 안타",
  "1내안": "1루 내야안타",
  좌중2: "좌중간 2루타",
  좌선2: "좌선상 2루타",
  투희번: "투수 희생번트",
  포희번: "포수 희생번트",
  "1희번": "1루 희생번트",
  투번: "투수 번트 아웃",
  "1실": "1루수 실책 출루",
  "중실,주자아웃": "중견수 실책 출루",
};
const detailOf = (pa: KbsaPlateAppearance) => DETAIL[pa.raw] ?? pa.raw;
// 실책 출루·희생번트는 스카우트 필터에서 범타로 센다
const resultOf = (pa: KbsaPlateAppearance): ResultType =>
  pa.result === "SAC" || pa.result === "ROE" ? "OUT" : pa.result;

// 기본 진루 규칙과 다른 실제 주루 (KBSA 기록과 영상으로 확인)
const MOVES: Record<string, RunnerMove[]> = {
  "7말 신지호": [{ from: "B", to: "OUT" }, { from: "2", to: "3" }],
  "8초 최윤우": [{ from: "B", to: "OUT" }, { from: "1", to: "2" }],
  "9초 권민수": [{ from: "B", to: "OUT" }, { from: "1", to: "2" }],
  "9초 김동현": [{ from: "B", to: "OUT" }, { from: "2", to: "3" }],
};
const keyOf = (pa: KbsaPlateAppearance) => `${pa.inning}${pa.half} ${pa.batter}`;

// ── 기록원 화면: 6회초부터 기록. 9회말 1사 1·2루, 5번 오유찬 타석에서 멈춰 있다. ──
// 이 구간의 투수는 충암고 김지율, 강릉고 김민찬으로 바뀌지 않는다.
const LIVE_FROM = 6;
const STOP_AT = "9말 오유찬";
const stopIndex = KBSA_PLATE_APPEARANCES.findIndex((pa) => keyOf(pa) === STOP_AT);
const liveRows = KBSA_PLATE_APPEARANCES.slice(0, stopIndex).filter((pa) => pa.inning >= LIVE_FROM);

let evSeq = 0;
const liveEvents: GameEvent[] = liveRows.flatMap((pa): GameEvent[] => {
  const base = { videoTime: pa.videoTime, source: "official" as const };
  const event: GameEvent = { ...base, id: `k${++evSeq}`, kind: "pa", result: resultOf(pa), detail: detailOf(pa), moves: MOVES[keyOf(pa)] };
  if (pa.raw !== "중안,도루자") return [event];
  return [event, { ...base, videoTime: null, id: `k${++evSeq}`, kind: "running", play: "caught_stealing", detail: "2루 도루 실패", moves: [{ from: "1", to: "OUT" }] }];
});

export const LIVE_GAME: LiveGame = {
  gameId: KBSA_GAME.id,
  away: {
    name: KBSA_GAME.away.school,
    lineup: ["전나엘", "최윤우", "원지우", "박상준", "이범규", "송관호", "권민수", "김동현", "이건중"],
    pitcherId: pitcherId("김민찬"),
  },
  home: {
    name: KBSA_GAME.home.school,
    lineup: ["장민제", "안건우", "배정호", "신지호", "오유찬", "김윤", "장근우", "김현우", "김승하"],
    pitcherId: pitcherId("김지율"),
  },
  // 5회까지: 강릉고 1점(1회), 안타 4·볼넷 1 / 충암고 0점, 안타 2. 6회초는 4번 박상준, 6회말은 9번 김승하부터.
  start: {
    inning: 6,
    half: "초",
    order: { away: 3, home: 8 },
    lineScore: { away: [1, 0, 0, 0, 0], home: [0, 0, 0, 0, 0] },
    hits: { away: 4, home: 2 },
    walks: { away: 1, home: 0 },
  },
  events: liveEvents,
};

// ── 기록원 화면 이전(1~5회)에 두 투수가 던진 타석 ───────────────────────────
export const PAST_PLATE_APPEARANCES: PlateAppearance[] = KBSA_PLATE_APPEARANCES.filter(
  (pa) => pa.inning < LIVE_FROM && CANDIDATES.some((c) => c.name === pa.pitcher),
).map((pa, i) => {
  const team = pa.half === "초" ? LIVE_GAME.away : LIVE_GAME.home;
  return {
    id: `kp${i + 1}`,
    gameId: KBSA_GAME.id,
    pitcherId: pitcherId(pa.pitcher),
    inning: pa.inning,
    half: pa.half,
    outs: pa.outs,
    runners: pa.runners,
    batter: `${team.lineup.indexOf(pa.batter) + 1}번 ${pa.batter}`,
    result: resultOf(pa),
    detail: detailOf(pa),
    videoTime: pa.videoTime,
    source: "official",
  };
});
