// KBSA(대한야구소프트볼협회) 공개 기록·영상에서 옮긴 실제 고교야구 샘플.
// 협회 사용 허락을 받은 뒤 크롬으로 페이지를 직접 열어 옮겼다 (2026-12-05).
// - 시즌 기록: https://www.korea-baseball.com/record/record/player_record?kind_cd=31
// - 경기 기록: https://www.korea-baseball.com/game/record_detail?game_idx=39215
// - 경기 영상: KBSA 공식 유튜브 https://www.youtube.com/watch?v=3zeYW8qrc0g
//
// 타석 순서·결과·이닝은 KBSA 경기기록 표를 그대로 옮겼다.
// 아웃·주자는 그 순서로 계산한 값이고, 아웃 플레이에서 주자가 얼마나 진루했는지는 기록에 없어 추정이 섞여 있다.
// videoTime이 있는 타석은 영상 점수판(이닝·아웃·주자)으로 직접 확인했다. 타석 시작 직전 ±30초 안이다.

export const KBSA_SOURCE = {
  name: "대한야구소프트볼협회(KBSA)",
  recordUrl: "https://www.korea-baseball.com/record/record/player_record?kind_cd=31",
  checkedAt: "2026-12-05",
} as const;

export type KbsaPitcher = {
  id: string; // KBSA person_no
  name: string;
  school: string;
  backNumber: number;
  season: {
    year: 2026;
    era: number;
    games: number;
    wins: number;
    losses: number;
    innings: string; // 야구식 표기: "132.1" = 132⅓이닝
    hits: number;
    homeRuns: number;
    walks: number;
    intentionalWalks: number;
    hitByPitch: number;
    strikeouts: number;
    runs: number;
    earnedRuns: number;
    whip: number;
  };
  recordUrl: string;
};

const recordUrl = (clubIdx: number, personNo: string) =>
  `https://www.korea-baseball.com/record/record/player_record?kind_cd=31&record_type=2&begin_year=2026&end_year=2026&club_idx=${clubIdx}&person_no=${personNo}`;

export const KBSA_PITCHERS: KbsaPitcher[] = [
  {
    id: "201902004313",
    name: "김지율",
    school: "충암고",
    backNumber: 18,
    season: { year: 2026, era: 1.57, games: 29, wins: 17, losses: 2, innings: "132.1", hits: 80, homeRuns: 3, walks: 38, intentionalWalks: 2, hitByPitch: 8, strikeouts: 171, runs: 31, earnedRuns: 23, whip: 0.91 },
    recordUrl: recordUrl(181, "201902004313"),
  },
  {
    id: "201702003033",
    name: "김정운",
    school: "충암고",
    backNumber: 21,
    season: { year: 2026, era: 1.76, games: 19, wins: 4, losses: 2, innings: "40.2", hits: 20, homeRuns: 1, walks: 27, intentionalWalks: 1, hitByPitch: 3, strikeouts: 46, runs: 12, earnedRuns: 8, whip: 1.17 },
    recordUrl: recordUrl(181, "201702003033"),
  },
  {
    id: "201901002805",
    name: "김민찬",
    school: "강릉고",
    backNumber: 1,
    season: { year: 2026, era: 2.21, games: 22, wins: 8, losses: 1, innings: "61", hits: 55, homeRuns: 0, walks: 8, intentionalWalks: 2, hitByPitch: 5, strikeouts: 55, runs: 21, earnedRuns: 15, whip: 1.07 },
    recordUrl: recordUrl(193, "201901002805"),
  },
  {
    id: "201702002359",
    name: "임준원",
    school: "강릉고",
    backNumber: 23,
    season: { year: 2026, era: 3.06, games: 23, wins: 6, losses: 1, innings: "53", hits: 44, homeRuns: 1, walks: 19, intentionalWalks: 3, hitByPitch: 3, strikeouts: 74, runs: 31, earnedRuns: 18, whip: 1.25 },
    recordUrl: recordUrl(193, "201702002359"),
  },
];

export const KBSA_GAME = {
  id: "kbsa-39215",
  kbsaGameIdx: 39215,
  date: "2026-08-22",
  league: "제54회 봉황대기 전국고교야구대회 16강전",
  stadium: "목동야구장",
  away: { school: "강릉고", runs: 1 },
  home: { school: "충암고", runs: 2 },
  winningPitcher: "김지율",
  losingPitcher: "김민찬",
  youtubeId: "3zeYW8qrc0g",
  recordUrl: "https://www.korea-baseball.com/game/record_detail?game_idx=39215",
  // 이 경기에서 각 투수의 기록 (KBSA 경기기록 표)
  pitching: [
    { name: "김승민", school: "충암고", role: "선발", innings: "0.1", battersFaced: 4, pitches: 15, hits: 2, walks: 1, strikeouts: 0, runs: 1 },
    { name: "김정운", school: "충암고", role: "교체", innings: "4", battersFaced: 15, pitches: 59, hits: 2, walks: 0, strikeouts: 6, runs: 0 },
    { name: "김지율", school: "충암고", role: "교체", innings: "4.2", battersFaced: 17, pitches: 69, hits: 1, walks: 2, strikeouts: 8, runs: 0 },
    { name: "임준원", school: "강릉고", role: "선발", innings: "4.2", battersFaced: 16, pitches: 58, hits: 2, walks: 0, strikeouts: 5, runs: 0 },
    { name: "김민찬", school: "강릉고", role: "교체", innings: "3.2", battersFaced: 17, pitches: 69, hits: 5, walks: 2, strikeouts: 3, runs: 2 },
  ],
} as const;

export type KbsaResult = "K" | "BB" | "HIT" | "OUT" | "ROE" | "SAC"; // ROE: 실책 출루, SAC: 희생번트
export type KbsaRunners = "없음" | "1루" | "2루" | "3루" | "1·2루" | "1·3루" | "2·3루" | "만루";

export type KbsaPlateAppearance = {
  inning: number;
  half: "초" | "말"; // 초: 강릉고 공격, 말: 충암고 공격
  outs: 0 | 1 | 2; // 타석 시작 시점
  runners: KbsaRunners; // 타석 시작 시점
  batter: string;
  pitcher: string;
  raw: string; // KBSA 기록 표기 그대로
  result: KbsaResult;
  videoTime: number | null; // 유튜브 경기 영상의 초
};

type Row = [number, "초" | "말", 0 | 1 | 2, KbsaRunners, string, string, string, KbsaResult, number | null];

const rows: Row[] = [
  // 1회초: 김승민 → 김정운
  [1, "초", 0, "없음", "전나엘", "김승민", "4구", "BB", null],
  [1, "초", 0, "1루", "최윤우", "김승민", "우안", "HIT", null],
  [1, "초", 0, "1·2루", "원지우", "김승민", "투번", "OUT", null],
  [1, "초", 1, "2·3루", "박상준", "김승민", "중안", "HIT", null], // 1타점
  [1, "초", 1, "1·3루", "이범규", "김정운", "보크,삼진", "K", 600],
  [1, "초", 2, "2·3루", "송관호", "김정운", "삼진", "K", 740],
  // 1회말: 임준원
  [1, "말", 0, "없음", "장민제", "임준원", "삼진", "K", null],
  [1, "말", 1, "없음", "안건우", "임준원", "삼진", "K", null],
  [1, "말", 2, "없음", "배정호", "임준원", "2플", "OUT", null],
  [2, "초", 0, "없음", "권민수", "김정운", "좌안", "HIT", null],
  [2, "초", 0, "1루", "김동현", "김정운", "포파플", "OUT", null],
  [2, "초", 1, "1루", "이건중", "김정운", "좌파플", "OUT", null],
  [2, "초", 2, "1루", "전나엘", "김정운", "삼진", "K", null],
  [2, "말", 0, "없음", "신지호", "임준원", "삼진", "K", null],
  [2, "말", 1, "없음", "오유찬", "임준원", "우플", "OUT", null],
  [2, "말", 2, "없음", "김윤", "임준원", "좌플", "OUT", null],
  [3, "초", 0, "없음", "최윤우", "김정운", "좌플", "OUT", null],
  [3, "초", 1, "없음", "원지우", "김정운", "삼진", "K", null],
  [3, "초", 2, "없음", "박상준", "김정운", "우플", "OUT", null],
  [3, "말", 0, "없음", "장근우", "임준원", "삼진", "K", null],
  [3, "말", 1, "없음", "김현우", "임준원", "2땅", "OUT", null],
  [3, "말", 2, "없음", "김승하", "임준원", "삼진", "K", null],
  [4, "초", 0, "없음", "이범규", "김정운", "3파플", "OUT", null],
  [4, "초", 1, "없음", "송관호", "김정운", "낫아웃-", "K", null],
  [4, "초", 2, "없음", "권민수", "김정운", "1땅", "OUT", null],
  [4, "말", 0, "없음", "장민제", "임준원", "중플", "OUT", null],
  [4, "말", 1, "없음", "안건우", "임준원", "우안", "HIT", null],
  [4, "말", 1, "1루", "배정호", "임준원", "2플", "OUT", null],
  [4, "말", 2, "1루", "신지호", "임준원", "폭투,2땅", "OUT", null],
  // 5회초: 김정운 → 김지율
  [5, "초", 0, "없음", "김동현", "김정운", "삼진", "K", null],
  [5, "초", 1, "없음", "이건중", "김정운", "우중안", "HIT", null],
  [5, "초", 1, "1루", "전나엘", "김정운", "1실", "ROE", null],
  [5, "초", 1, "1·2루", "최윤우", "김지율", "포파플", "OUT", null],
  [5, "초", 2, "1·2루", "원지우", "김지율", "삼진", "K", 4075],
  // 5회말: 임준원 → 김민찬
  [5, "말", 0, "없음", "오유찬", "임준원", "중실,주자아웃", "ROE", null],
  [5, "말", 1, "없음", "김윤", "임준원", "좌선2", "HIT", null],
  [5, "말", 1, "2루", "장근우", "임준원", "우플", "OUT", null],
  [5, "말", 2, "2루", "김현우", "김민찬", "좌플", "OUT", null],
  [6, "초", 0, "없음", "박상준", "김지율", "좌플", "OUT", null],
  [6, "초", 1, "없음", "이범규", "김지율", "삼진", "K", null],
  [6, "초", 2, "없음", "송관호", "김지율", "삼진", "K", null],
  [6, "말", 0, "없음", "김승하", "김민찬", "3직", "OUT", null],
  [6, "말", 1, "없음", "장민제", "김민찬", "중안,도루자", "HIT", null],
  [6, "말", 2, "없음", "안건우", "김민찬", "유플", "OUT", null],
  [7, "초", 0, "없음", "권민수", "김지율", "삼진", "K", null],
  [7, "초", 1, "없음", "김동현", "김지율", "삼진", "K", null],
  [7, "초", 2, "없음", "이건중", "김지율", "삼진", "K", null],
  [7, "말", 0, "없음", "배정호", "김민찬", "좌중2", "HIT", null],
  [7, "말", 0, "2루", "신지호", "김민찬", "포희번", "SAC", null],
  [7, "말", 1, "3루", "오유찬", "김민찬", "삼진", "K", 6855],
  [7, "말", 2, "3루", "김윤", "김민찬", "좌중2", "HIT", 7025], // 동점 타점
  [7, "말", 2, "2루", "장근우", "김민찬", "삼진", "K", 7080],
  [8, "초", 0, "없음", "전나엘", "김지율", "1내안", "HIT", null],
  [8, "초", 0, "1루", "최윤우", "김지율", "투희번", "SAC", null],
  [8, "초", 1, "2루", "원지우", "김지율", "삼진", "K", 7690],
  [8, "초", 2, "2루", "박상준", "김지율", "4구", "BB", 7765],
  [8, "초", 2, "1·2루", "이범규", "김지율", "삼진", "K", 7860],
  [8, "말", 0, "없음", "김현우", "김민찬", "3땅", "OUT", null],
  [8, "말", 1, "없음", "김승하", "김민찬", "중플", "OUT", null],
  [8, "말", 2, "없음", "장민제", "김민찬", "삼진", "K", null],
  [9, "초", 0, "없음", "송관호", "김지율", "4구", "BB", null],
  [9, "초", 0, "1루", "권민수", "김지율", "1희번", "SAC", null],
  [9, "초", 1, "2루", "김동현", "김지율", "1땅", "OUT", null],
  [9, "초", 2, "3루", "이건중", "김지율", "포파플", "OUT", null],
  [9, "말", 0, "없음", "안건우", "김민찬", "우플", "OUT", null],
  [9, "말", 1, "없음", "배정호", "김민찬", "우안", "HIT", null],
  [9, "말", 1, "1루", "신지호", "김민찬", "중안", "HIT", null],
  [9, "말", 1, "1·2루", "오유찬", "김민찬", "4구", "BB", 9145],
  [9, "말", 1, "만루", "김윤", "김민찬", "4구", "BB", 9395], // 끝내기 밀어내기
];

export const KBSA_PLATE_APPEARANCES: KbsaPlateAppearance[] = rows.map(
  ([inning, half, outs, runners, batter, pitcher, raw, result, videoTime]) => ({
    inning, half, outs, runners, batter, pitcher, raw, result, videoTime,
  }),
);
