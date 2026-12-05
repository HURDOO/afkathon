// KBSA(대한야구소프트볼협회) 공개 기록·중계에서 옮긴 실제 고교야구 데이터.
// 협회 사용 허락을 받은 뒤 크롬으로 페이지를 한 장씩 열어 옮겼다 (2026-12-05). 자동 크롤링 금지.
// - 선수 정보(투타·생년월일·지역): https://www.korea-baseball.com/info/player/player_list
// - 시즌 기록: https://www.korea-baseball.com/record/record/player_record?kind_cd=31
// - 경기 기록: https://www.korea-baseball.com/game/record_detail?game_idx=39215
// - 경기 영상: KBSA 공식 유튜브 https://www.youtube.com/watch?v=3zeYW8qrc0g
//
// 학년은 2026 시즌 기준이며 생년월일과 소속 연도로 판단했다.
// 타석 순서·결과·이닝은 KBSA 경기기록 표 그대로다. 아웃·주자는 그 순서로 계산했고, 아웃 플레이 때의 진루는 일부 추정이다.
// videoTime이 있는 타석은 중계 화면의 점수판(이닝·아웃·주자)으로 확인했다. 타석 시작 직전 ±30초 안이다.

export const KBSA_SOURCE = {
  "name": "대한야구소프트볼협회(KBSA)",
  "recordUrl": "https://www.korea-baseball.com/record/record/player_record?kind_cd=31",
  "checkedAt": "2026-12-05"
};

export const KBSA_PITCHERS = [
  {
    "id": "201902004313",
    "name": "김지율",
    "school": "충암고",
    "backNumber": 18,
    "season": {
      "year": 2026,
      "era": 1.57,
      "games": 29,
      "wins": 17,
      "losses": 2,
      "innings": "132.1",
      "hits": 80,
      "homeRuns": 3,
      "walks": 38,
      "intentionalWalks": 2,
      "hitByPitch": 8,
      "strikeouts": 171,
      "runs": 31,
      "earnedRuns": 23,
      "whip": 0.91
    },
    "recordUrl": "https://www.korea-baseball.com/record/record/player_record?kind_cd=31&record_type=2&begin_year=2026&end_year=2026&club_idx=181&person_no=201902004313",
    "profile": {
      "birth": "2008-10-28",
      "grade": 3,
      "hand": "right",
      "region": "서울",
      "height": 186,
      "weight": 90,
      "batters": 519
    },
    "profileUrl": "https://www.korea-baseball.com/info/player/player_view?person_no=201902004313&gubun=P"
  },
  {
    "id": "201702003033",
    "name": "김정운",
    "school": "충암고",
    "backNumber": 21,
    "season": {
      "year": 2026,
      "era": 1.76,
      "games": 19,
      "wins": 4,
      "losses": 2,
      "innings": "40.2",
      "hits": 20,
      "homeRuns": 1,
      "walks": 27,
      "intentionalWalks": 1,
      "hitByPitch": 3,
      "strikeouts": 46,
      "runs": 12,
      "earnedRuns": 8,
      "whip": 1.17
    },
    "recordUrl": "https://www.korea-baseball.com/record/record/player_record?kind_cd=31&record_type=2&begin_year=2026&end_year=2026&club_idx=181&person_no=201702003033",
    "profile": {
      "birth": "2008-03-04",
      "grade": 3,
      "hand": "left",
      "region": "서울",
      "height": 195,
      "weight": 101,
      "batters": 174
    },
    "profileUrl": "https://www.korea-baseball.com/info/player/player_view?person_no=201702003033&gubun=P"
  },
  {
    "id": "201901002805",
    "name": "김민찬",
    "school": "강릉고",
    "backNumber": 1,
    "season": {
      "year": 2026,
      "era": 2.21,
      "games": 22,
      "wins": 8,
      "losses": 1,
      "innings": "61",
      "hits": 55,
      "homeRuns": 0,
      "walks": 8,
      "intentionalWalks": 2,
      "hitByPitch": 5,
      "strikeouts": 55,
      "runs": 21,
      "earnedRuns": 15,
      "whip": 1.07
    },
    "recordUrl": "https://www.korea-baseball.com/record/record/player_record?kind_cd=31&record_type=2&begin_year=2026&end_year=2026&club_idx=193&person_no=201901002805",
    "profile": {
      "birth": "2008-04-11",
      "grade": 3,
      "hand": "right",
      "region": "강원",
      "height": 187,
      "weight": 90,
      "batters": 249
    },
    "profileUrl": "https://www.korea-baseball.com/info/player/player_view?person_no=201901002805&gubun=P"
  },
  {
    "id": "201702002359",
    "name": "임준원",
    "school": "강릉고",
    "backNumber": 23,
    "season": {
      "year": 2026,
      "era": 3.06,
      "games": 23,
      "wins": 6,
      "losses": 1,
      "innings": "53",
      "hits": 44,
      "homeRuns": 1,
      "walks": 19,
      "intentionalWalks": 3,
      "hitByPitch": 3,
      "strikeouts": 74,
      "runs": 31,
      "earnedRuns": 18,
      "whip": 1.25
    },
    "recordUrl": "https://www.korea-baseball.com/record/record/player_record?kind_cd=31&record_type=2&begin_year=2026&end_year=2026&club_idx=193&person_no=201702002359",
    "profile": {
      "birth": "2007-01-27",
      "grade": 3,
      "hand": "left",
      "region": "강원",
      "height": 187,
      "weight": 93,
      "batters": 232
    },
    "profileUrl": "https://www.korea-baseball.com/info/player/player_view?person_no=201702002359&gubun=P"
  }
];

export const KBSA_GAME = {
  "id": "kbsa-39215",
  "kbsaGameIdx": 39215,
  "date": "2026-08-22",
  "league": "제54회 봉황대기 전국고교야구대회 16강전",
  "stadium": "목동야구장",
  "away": {
    "school": "강릉고",
    "runs": 1
  },
  "home": {
    "school": "충암고",
    "runs": 2
  },
  "winningPitcher": "김지율",
  "losingPitcher": "김민찬",
  "youtubeId": "3zeYW8qrc0g",
  "recordUrl": "https://www.korea-baseball.com/game/record_detail?game_idx=39215",
  "pitching": [
    {
      "name": "김승민",
      "school": "충암고",
      "role": "선발",
      "innings": "0.1",
      "battersFaced": 4,
      "pitches": 15,
      "hits": 2,
      "walks": 1,
      "strikeouts": 0,
      "runs": 1
    },
    {
      "name": "김정운",
      "school": "충암고",
      "role": "교체",
      "innings": "4",
      "battersFaced": 15,
      "pitches": 59,
      "hits": 2,
      "walks": 0,
      "strikeouts": 6,
      "runs": 0
    },
    {
      "name": "김지율",
      "school": "충암고",
      "role": "교체",
      "innings": "4.2",
      "battersFaced": 17,
      "pitches": 69,
      "hits": 1,
      "walks": 2,
      "strikeouts": 8,
      "runs": 0
    },
    {
      "name": "임준원",
      "school": "강릉고",
      "role": "선발",
      "innings": "4.2",
      "battersFaced": 16,
      "pitches": 58,
      "hits": 2,
      "walks": 0,
      "strikeouts": 5,
      "runs": 0
    },
    {
      "name": "김민찬",
      "school": "강릉고",
      "role": "교체",
      "innings": "3.2",
      "battersFaced": 17,
      "pitches": 69,
      "hits": 5,
      "walks": 2,
      "strikeouts": 3,
      "runs": 2
    }
  ]
};

// result: K 삼진, BB 볼넷, HIT 안타, OUT 범타, ROE 실책 출루, SAC 희생번트
export const KBSA_PLATE_APPEARANCES = [
  {"inning": 1, "half": "초", "outs": 0, "runners": "없음", "batter": "전나엘", "pitcher": "김승민", "raw": "4구", "result": "BB", "videoTime": null},
  {"inning": 1, "half": "초", "outs": 0, "runners": "1루", "batter": "최윤우", "pitcher": "김승민", "raw": "우안", "result": "HIT", "videoTime": null},
  {"inning": 1, "half": "초", "outs": 0, "runners": "1·2루", "batter": "원지우", "pitcher": "김승민", "raw": "투번", "result": "OUT", "videoTime": null},
  {"inning": 1, "half": "초", "outs": 1, "runners": "2·3루", "batter": "박상준", "pitcher": "김승민", "raw": "중안", "result": "HIT", "videoTime": null},
  {"inning": 1, "half": "초", "outs": 1, "runners": "1·3루", "batter": "이범규", "pitcher": "김정운", "raw": "보크,삼진", "result": "K", "videoTime": 600},
  {"inning": 1, "half": "초", "outs": 2, "runners": "2·3루", "batter": "송관호", "pitcher": "김정운", "raw": "삼진", "result": "K", "videoTime": 740},
  {"inning": 1, "half": "말", "outs": 0, "runners": "없음", "batter": "장민제", "pitcher": "임준원", "raw": "삼진", "result": "K", "videoTime": null},
  {"inning": 1, "half": "말", "outs": 1, "runners": "없음", "batter": "안건우", "pitcher": "임준원", "raw": "삼진", "result": "K", "videoTime": null},
  {"inning": 1, "half": "말", "outs": 2, "runners": "없음", "batter": "배정호", "pitcher": "임준원", "raw": "2플", "result": "OUT", "videoTime": null},
  {"inning": 2, "half": "초", "outs": 0, "runners": "없음", "batter": "권민수", "pitcher": "김정운", "raw": "좌안", "result": "HIT", "videoTime": null},
  {"inning": 2, "half": "초", "outs": 0, "runners": "1루", "batter": "김동현", "pitcher": "김정운", "raw": "포파플", "result": "OUT", "videoTime": null},
  {"inning": 2, "half": "초", "outs": 1, "runners": "1루", "batter": "이건중", "pitcher": "김정운", "raw": "좌파플", "result": "OUT", "videoTime": null},
  {"inning": 2, "half": "초", "outs": 2, "runners": "1루", "batter": "전나엘", "pitcher": "김정운", "raw": "삼진", "result": "K", "videoTime": null},
  {"inning": 2, "half": "말", "outs": 0, "runners": "없음", "batter": "신지호", "pitcher": "임준원", "raw": "삼진", "result": "K", "videoTime": null},
  {"inning": 2, "half": "말", "outs": 1, "runners": "없음", "batter": "오유찬", "pitcher": "임준원", "raw": "우플", "result": "OUT", "videoTime": null},
  {"inning": 2, "half": "말", "outs": 2, "runners": "없음", "batter": "김윤", "pitcher": "임준원", "raw": "좌플", "result": "OUT", "videoTime": null},
  {"inning": 3, "half": "초", "outs": 0, "runners": "없음", "batter": "최윤우", "pitcher": "김정운", "raw": "좌플", "result": "OUT", "videoTime": null},
  {"inning": 3, "half": "초", "outs": 1, "runners": "없음", "batter": "원지우", "pitcher": "김정운", "raw": "삼진", "result": "K", "videoTime": null},
  {"inning": 3, "half": "초", "outs": 2, "runners": "없음", "batter": "박상준", "pitcher": "김정운", "raw": "우플", "result": "OUT", "videoTime": null},
  {"inning": 3, "half": "말", "outs": 0, "runners": "없음", "batter": "장근우", "pitcher": "임준원", "raw": "삼진", "result": "K", "videoTime": null},
  {"inning": 3, "half": "말", "outs": 1, "runners": "없음", "batter": "김현우", "pitcher": "임준원", "raw": "2땅", "result": "OUT", "videoTime": null},
  {"inning": 3, "half": "말", "outs": 2, "runners": "없음", "batter": "김승하", "pitcher": "임준원", "raw": "삼진", "result": "K", "videoTime": null},
  {"inning": 4, "half": "초", "outs": 0, "runners": "없음", "batter": "이범규", "pitcher": "김정운", "raw": "3파플", "result": "OUT", "videoTime": null},
  {"inning": 4, "half": "초", "outs": 1, "runners": "없음", "batter": "송관호", "pitcher": "김정운", "raw": "낫아웃-", "result": "K", "videoTime": null},
  {"inning": 4, "half": "초", "outs": 2, "runners": "없음", "batter": "권민수", "pitcher": "김정운", "raw": "1땅", "result": "OUT", "videoTime": null},
  {"inning": 4, "half": "말", "outs": 0, "runners": "없음", "batter": "장민제", "pitcher": "임준원", "raw": "중플", "result": "OUT", "videoTime": null},
  {"inning": 4, "half": "말", "outs": 1, "runners": "없음", "batter": "안건우", "pitcher": "임준원", "raw": "우안", "result": "HIT", "videoTime": null},
  {"inning": 4, "half": "말", "outs": 1, "runners": "1루", "batter": "배정호", "pitcher": "임준원", "raw": "2플", "result": "OUT", "videoTime": null},
  {"inning": 4, "half": "말", "outs": 2, "runners": "1루", "batter": "신지호", "pitcher": "임준원", "raw": "폭투,2땅", "result": "OUT", "videoTime": null},
  {"inning": 5, "half": "초", "outs": 0, "runners": "없음", "batter": "김동현", "pitcher": "김정운", "raw": "삼진", "result": "K", "videoTime": null},
  {"inning": 5, "half": "초", "outs": 1, "runners": "없음", "batter": "이건중", "pitcher": "김정운", "raw": "우중안", "result": "HIT", "videoTime": null},
  {"inning": 5, "half": "초", "outs": 1, "runners": "1루", "batter": "전나엘", "pitcher": "김정운", "raw": "1실", "result": "ROE", "videoTime": null},
  {"inning": 5, "half": "초", "outs": 1, "runners": "1·2루", "batter": "최윤우", "pitcher": "김지율", "raw": "포파플", "result": "OUT", "videoTime": null},
  {"inning": 5, "half": "초", "outs": 2, "runners": "1·2루", "batter": "원지우", "pitcher": "김지율", "raw": "삼진", "result": "K", "videoTime": 4075},
  {"inning": 5, "half": "말", "outs": 0, "runners": "없음", "batter": "오유찬", "pitcher": "임준원", "raw": "중실,주자아웃", "result": "ROE", "videoTime": null},
  {"inning": 5, "half": "말", "outs": 1, "runners": "없음", "batter": "김윤", "pitcher": "임준원", "raw": "좌선2", "result": "HIT", "videoTime": null},
  {"inning": 5, "half": "말", "outs": 1, "runners": "2루", "batter": "장근우", "pitcher": "임준원", "raw": "우플", "result": "OUT", "videoTime": null},
  {"inning": 5, "half": "말", "outs": 2, "runners": "2루", "batter": "김현우", "pitcher": "김민찬", "raw": "좌플", "result": "OUT", "videoTime": null},
  {"inning": 6, "half": "초", "outs": 0, "runners": "없음", "batter": "박상준", "pitcher": "김지율", "raw": "좌플", "result": "OUT", "videoTime": null},
  {"inning": 6, "half": "초", "outs": 1, "runners": "없음", "batter": "이범규", "pitcher": "김지율", "raw": "삼진", "result": "K", "videoTime": null},
  {"inning": 6, "half": "초", "outs": 2, "runners": "없음", "batter": "송관호", "pitcher": "김지율", "raw": "삼진", "result": "K", "videoTime": null},
  {"inning": 6, "half": "말", "outs": 0, "runners": "없음", "batter": "김승하", "pitcher": "김민찬", "raw": "3직", "result": "OUT", "videoTime": null},
  {"inning": 6, "half": "말", "outs": 1, "runners": "없음", "batter": "장민제", "pitcher": "김민찬", "raw": "중안,도루자", "result": "HIT", "videoTime": null},
  {"inning": 6, "half": "말", "outs": 2, "runners": "없음", "batter": "안건우", "pitcher": "김민찬", "raw": "유플", "result": "OUT", "videoTime": null},
  {"inning": 7, "half": "초", "outs": 0, "runners": "없음", "batter": "권민수", "pitcher": "김지율", "raw": "삼진", "result": "K", "videoTime": null},
  {"inning": 7, "half": "초", "outs": 1, "runners": "없음", "batter": "김동현", "pitcher": "김지율", "raw": "삼진", "result": "K", "videoTime": null},
  {"inning": 7, "half": "초", "outs": 2, "runners": "없음", "batter": "이건중", "pitcher": "김지율", "raw": "삼진", "result": "K", "videoTime": null},
  {"inning": 7, "half": "말", "outs": 0, "runners": "없음", "batter": "배정호", "pitcher": "김민찬", "raw": "좌중2", "result": "HIT", "videoTime": null},
  {"inning": 7, "half": "말", "outs": 0, "runners": "2루", "batter": "신지호", "pitcher": "김민찬", "raw": "포희번", "result": "SAC", "videoTime": null},
  {"inning": 7, "half": "말", "outs": 1, "runners": "3루", "batter": "오유찬", "pitcher": "김민찬", "raw": "삼진", "result": "K", "videoTime": 6855},
  {"inning": 7, "half": "말", "outs": 2, "runners": "3루", "batter": "김윤", "pitcher": "김민찬", "raw": "좌중2", "result": "HIT", "videoTime": 7025},
  {"inning": 7, "half": "말", "outs": 2, "runners": "2루", "batter": "장근우", "pitcher": "김민찬", "raw": "삼진", "result": "K", "videoTime": 7080},
  {"inning": 8, "half": "초", "outs": 0, "runners": "없음", "batter": "전나엘", "pitcher": "김지율", "raw": "1내안", "result": "HIT", "videoTime": null},
  {"inning": 8, "half": "초", "outs": 0, "runners": "1루", "batter": "최윤우", "pitcher": "김지율", "raw": "투희번", "result": "SAC", "videoTime": null},
  {"inning": 8, "half": "초", "outs": 1, "runners": "2루", "batter": "원지우", "pitcher": "김지율", "raw": "삼진", "result": "K", "videoTime": 7690},
  {"inning": 8, "half": "초", "outs": 2, "runners": "2루", "batter": "박상준", "pitcher": "김지율", "raw": "4구", "result": "BB", "videoTime": 7765},
  {"inning": 8, "half": "초", "outs": 2, "runners": "1·2루", "batter": "이범규", "pitcher": "김지율", "raw": "삼진", "result": "K", "videoTime": 7860},
  {"inning": 8, "half": "말", "outs": 0, "runners": "없음", "batter": "김현우", "pitcher": "김민찬", "raw": "3땅", "result": "OUT", "videoTime": null},
  {"inning": 8, "half": "말", "outs": 1, "runners": "없음", "batter": "김승하", "pitcher": "김민찬", "raw": "중플", "result": "OUT", "videoTime": null},
  {"inning": 8, "half": "말", "outs": 2, "runners": "없음", "batter": "장민제", "pitcher": "김민찬", "raw": "삼진", "result": "K", "videoTime": null},
  {"inning": 9, "half": "초", "outs": 0, "runners": "없음", "batter": "송관호", "pitcher": "김지율", "raw": "4구", "result": "BB", "videoTime": null},
  {"inning": 9, "half": "초", "outs": 0, "runners": "1루", "batter": "권민수", "pitcher": "김지율", "raw": "1희번", "result": "SAC", "videoTime": null},
  {"inning": 9, "half": "초", "outs": 1, "runners": "2루", "batter": "김동현", "pitcher": "김지율", "raw": "1땅", "result": "OUT", "videoTime": null},
  {"inning": 9, "half": "초", "outs": 2, "runners": "3루", "batter": "이건중", "pitcher": "김지율", "raw": "포파플", "result": "OUT", "videoTime": null},
  {"inning": 9, "half": "말", "outs": 0, "runners": "없음", "batter": "안건우", "pitcher": "김민찬", "raw": "우플", "result": "OUT", "videoTime": null},
  {"inning": 9, "half": "말", "outs": 1, "runners": "없음", "batter": "배정호", "pitcher": "김민찬", "raw": "우안", "result": "HIT", "videoTime": null},
  {"inning": 9, "half": "말", "outs": 1, "runners": "1루", "batter": "신지호", "pitcher": "김민찬", "raw": "중안", "result": "HIT", "videoTime": null},
  {"inning": 9, "half": "말", "outs": 1, "runners": "1·2루", "batter": "오유찬", "pitcher": "김민찬", "raw": "4구", "result": "BB", "videoTime": 9145},
  {"inning": 9, "half": "말", "outs": 1, "runners": "만루", "batter": "김윤", "pitcher": "김민찬", "raw": "4구", "result": "BB", "videoTime": 9395},
];
