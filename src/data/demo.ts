import type { GameEvent, LiveGame, PitchType } from "@/lib/game-sim";
import type { Game, PlateAppearance, Pitcher, ResultType, Runners } from "@/lib/types";

// 데모용 가상 선수·구단. 실존 선수·구단과 무관하다.
// TODO(팀): 실제 경기 영상·기록을 받으면 교체.

/** 트라이아웃 지원자 (스카우트 비교 대상) */
export const CANDIDATES: Pitcher[] = [
  { id: "p1", name: "강태윤", hand: "우투", age: 24, note: "대학야구 4년 · 선발 위주" },
  { id: "p2", name: "이도현", hand: "좌투", age: 22, note: "고교 졸업 후 사회인 1부 · 불펜" },
];

const OTHER_PITCHERS: Pitcher[] = [{ id: "hb1", name: "정민규", hand: "우투", age: 27, note: "한강 블루윙스" }];

export const ALL_PITCHERS = [...CANDIDATES, ...OTHER_PITCHERS];
export const pitcherName = (id: string) => ALL_PITCHERS.find((p) => p.id === id)?.name ?? "투수";

export const GAMES: Game[] = [
  { id: "g0", date: "2026-10-25", opponent: "인천 씨호크스", pitcherId: "p1", video: null },
  { id: "g3", date: "2026-11-08", opponent: "남양주 스톰", pitcherId: "p1", video: null },
  { id: "g2", date: "2026-11-15", opponent: "수원 레드폭스", pitcherId: "p1", video: null },
  {
    id: "g1",
    date: "2026-12-05",
    opponent: "한강 블루윙스",
    pitcherId: "p1",
    video: { src: "/videos/game1.mp4", source: "recorder", label: "팀 기록원 촬영" },
  },
  { id: "g7", date: "2026-10-26", opponent: "인천 씨호크스", pitcherId: "p2", video: null },
  { id: "g6", date: "2026-11-09", opponent: "남양주 스톰", pitcherId: "p2", video: null },
  { id: "g5", date: "2026-11-16", opponent: "한강 블루윙스", pitcherId: "p2", video: null },
  {
    id: "g4",
    date: "2026-11-23",
    opponent: "수원 레드폭스",
    pitcherId: "p2",
    video: { src: "/videos/game2.mp4", source: "player", label: "선수 업로드 하이라이트" },
  },
];

// ── 진행 중인 경기 (기록원 화면). 강태윤이 성수 언더독스 선발. ──────────────
let evSeq = 0;
const id = () => `g1e${++evSeq}`;
const base = (videoTime: number | null = null) => ({ id: id(), videoTime, source: "recorder" as const });
const ev = (result: ResultType, detail: string, videoTime: number | null = null): GameEvent => ({ ...base(videoTime), kind: "pa", result, detail });
const p = (...pitches: PitchType[]): GameEvent[] => pitches.map((pitch) => ({ ...base(), kind: "pitch", pitch }));
const B = "ball", S = "called_strike", F = "foul";

export const LIVE_GAME: LiveGame = {
  gameId: "g1",
  away: {
    name: "한강 블루윙스",
    lineup: ["서지호", "정우진", "윤재석", "최성민", "한동훈", "김하람", "박준", "오세훈", "임도윤"],
    pitcherId: "hb1",
  },
  home: {
    name: "성수 언더독스",
    lineup: ["이준혁", "김태오", "박건우", "장현수", "오지민", "신동하", "유재민", "남궁혁", "차민성"],
    pitcherId: "p1",
  },
  events: [
    // 1회초 (투구 기록 예시: 서지호 볼넷은 4구째 볼로 자동 처리)
    ...p(B, S, B, B), { ...base(5), kind: "pitch", pitch: "ball" },
    ...p(F), ev("HIT", "좌전 안타", 15),
    ...p(S, F, B), { ...base(25), kind: "pitch", pitch: "swinging_strike" },
    ev("OUT", "유격수 병살타", 36),
    // 1회말
    ev("HIT", "중전 안타"), ev("HIT", "2루타"), ev("OUT", "중견수 뜬공"), ev("HIT", "우전 안타"), ev("K", "헛스윙 삼진"), ev("OUT", "3루수 땅볼"),
    // 2회초
    ev("OUT", "2루수 뜬공", 48), ev("BB", "볼넷", 58), ev("K", "루킹 삼진", 70),
    { ...base(76), kind: "running", play: "stolen_base", detail: "2루 도루 성공", moves: [{ from: "1", to: "2" }] },
    ev("HIT", "좌전 안타", 82), ev("K", "헛스윙 삼진", 92),
    // 2회말
    ev("OUT", "유격수 땅볼"), ev("K", "헛스윙 삼진"), ev("OUT", "좌익수 뜬공"),
    // 3회초
    ev("HIT", "중전 안타", 104), ev("OUT", "우익수 뜬공", 114), ev("BB", "볼넷", 124), ev("HIT", "2루타", 136), ev("K", "루킹 삼진", 146), ev("OUT", "유격수 땅볼", 158),
    // 3회말
    ev("BB", "볼넷"), ev("K", "헛스윙 삼진"), ev("HIT", "홈런"), ev("OUT", "중견수 뜬공"), ev("OUT", "2루수 땅볼"),
    // 4회초 (진행 중: 8번 오세훈 타석 1-2)
    ev("K", "헛스윙 삼진", 170),
    ...p(B, S, F),
  ],
};

// ── 지난 경기 기록 (영상 없거나 선수 하이라이트) ─────────────────────────────
let seq = 0;
function pa(
  gameId: string,
  inning: number,
  half: "초" | "말",
  outs: 0 | 1 | 2,
  runners: Runners,
  batter: string,
  result: ResultType,
  detail: string,
  videoTime: number | null,
): PlateAppearance {
  const game = GAMES.find((g) => g.id === gameId)!;
  return { id: `pa${++seq}`, gameId, pitcherId: game.pitcherId, inning, half, outs, runners, batter, result, detail, videoTime, source: "recorder" };
}

export const PAST_PLATE_APPEARANCES: PlateAppearance[] = [
  // 강태윤
  pa("g2", 2, "말", 1, "1·3루", "6번 김하람", "K", "헛스윙 삼진", null),
  pa("g2", 4, "말", 0, "없음", "1번 서지호", "BB", "볼넷", null),
  pa("g3", 3, "초", 2, "만루", "3번 윤재석", "BB", "밀어내기 볼넷", null),
  pa("g3", 5, "초", 1, "1루", "9번 임도윤", "OUT", "병살타", null),
  pa("g0", 1, "초", 0, "1루", "2번 장민혁", "K", "헛스윙 삼진", null),

  // 이도현 — g4는 선수가 올린 하이라이트라 삼진만 담겨 있음
  pa("g4", 6, "말", 1, "2루", "3번 노태현", "K", "헛스윙 삼진", 22),
  pa("g4", 7, "말", 2, "1·2루", "4번 배성준", "K", "루킹 삼진", 71),
  pa("g4", 7, "말", 0, "1루", "2번 구민재", "BB", "볼넷", null),
  pa("g4", 6, "말", 0, "없음", "1번 문승우", "HIT", "우전 안타", null),
  pa("g5", 8, "초", 1, "1·3루", "5번 송지훈", "BB", "볼넷", null),
  pa("g5", 8, "초", 2, "만루", "6번 허준영", "OUT", "2루수 뜬공", null),
  pa("g6", 7, "초", 0, "없음", "7번 류찬", "K", "헛스윙 삼진", null),
  pa("g7", 9, "초", 1, "2루", "8번 홍석진", "K", "헛스윙 삼진", null),
];
