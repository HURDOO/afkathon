import type { Game, PlateAppearance, Pitcher, ResultType, Runners, Source } from "@/lib/types";

// 데모용 가상 트라이아웃 지원자 2명. 실존 선수·구단과 무관하다.
// TODO(팀): 실제 경기 영상·기록을 받으면 교체.

export const PITCHERS: Pitcher[] = [
  { id: "p1", name: "강태윤", hand: "우투", age: 24, note: "대학야구 4년 · 선발 위주" },
  { id: "p2", name: "이도현", hand: "좌투", age: 22, note: "고교 졸업 후 사회인 1부 · 불펜" },
];

export const GAMES: Game[] = [
  { id: "g0", date: "2026-10-25", opponent: "인천 씨호크스", pitcherId: "p1", video: null },
  { id: "g3", date: "2026-11-08", opponent: "남양주 스톰", pitcherId: "p1", video: null },
  { id: "g2", date: "2026-11-15", opponent: "수원 레드폭스", pitcherId: "p1", video: null },
  {
    id: "g1",
    date: "2026-11-22",
    opponent: "한강 블루윙스",
    pitcherId: "p1",
    video: { src: "/videos/game1.mp4", source: "recorder", label: "팀 기록원 촬영 · 경기 전체" },
  },
  { id: "g7", date: "2026-10-26", opponent: "인천 씨호크스", pitcherId: "p2", video: null },
  { id: "g6", date: "2026-11-09", opponent: "남양주 스톰", pitcherId: "p2", video: null },
  { id: "g5", date: "2026-11-16", opponent: "한강 블루윙스", pitcherId: "p2", video: null },
  {
    id: "g4",
    date: "2026-11-23",
    opponent: "수원 레드폭스",
    pitcherId: "p2",
    video: { src: "/videos/game2.mp4", source: "player", label: "선수 업로드 · 하이라이트" },
  },
];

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
  source: Source = "recorder",
): PlateAppearance {
  const game = GAMES.find((g) => g.id === gameId)!;
  return { id: `pa${++seq}`, gameId, pitcherId: game.pitcherId, inning, half, outs, runners, batter, result, detail, videoTime, source };
}

export const PLATE_APPEARANCES: PlateAppearance[] = [
  // 강태윤 — g1은 기록원 영상과 연결됨
  pa("g1", 1, "초", 1, "1루", "7번 박준", "K", "헛스윙 삼진", 12),
  pa("g1", 2, "초", 0, "없음", "4번 최성민", "HIT", "좌전 안타", 34),
  pa("g1", 3, "초", 2, "1·2루", "2번 정우진", "BB", "볼넷", 58),
  pa("g1", 4, "초", 1, "2루", "5번 한동훈", "K", "루킹 삼진", 96),
  pa("g1", 5, "초", 2, "없음", "8번 오세훈", "OUT", "유격수 땅볼", 131),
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
