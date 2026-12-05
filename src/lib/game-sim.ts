import type { PlateAppearance, ResultType, Runners, Source } from "@/lib/types";

// 경기 기록의 단일 원천: 타석 결과(이벤트)를 순서대로 재생해서
// 스코어보드·현재 상황·투수 기록·스카우트용 타석 목록을 모두 계산한다.

export type Half = "초" | "말";

export type GameEvent = {
  id: string;
  result: ResultType;
  detail: string; // "헛스윙 삼진", "2루타", "유격수 땅볼" …
  videoTime: number | null;
  source: Source;
  rawText?: string; // AI로 기록한 경우 원문
};

export type TeamSide = {
  name: string;
  lineup: string[]; // 1~9번 타자 이름
  pitcherId: string; // 이 팀의 투수 (상대 타자를 상대함)
};

export type LiveGame = {
  gameId: string;
  away: TeamSide; // 초 공격
  home: TeamSide; // 말 공격
  events: GameEvent[];
};

type Bases = [boolean, boolean, boolean]; // 1루, 2루, 3루

export type PlayLog = PlateAppearance & { runs: number; outsAfter: number; basesAfter: Bases; eventId: string };

export type GameState = {
  inning: number;
  half: Half;
  outs: number;
  bases: Bases;
  batter: string; // 다음 타자 "9번 임도윤"
  pitcherId: string;
  lineScore: { away: number[]; home: number[] }; // 이닝별 득점
  totals: { away: TeamTotals; home: TeamTotals };
  plays: PlayLog[];
};

type TeamTotals = { R: number; H: number; BB: number };

export function basesToRunners([b1, b2, b3]: Bases): Runners {
  const key = `${b1 ? 1 : ""}${b2 ? 2 : ""}${b3 ? 3 : ""}`;
  const map: Record<string, Runners> = { "": "없음", "1": "1루", "2": "2루", "3": "3루", "12": "1·2루", "13": "1·3루", "23": "2·3루", "123": "만루" };
  return map[key];
}

function hitBases(detail: string) {
  if (detail.includes("홈런")) return 4;
  if (detail.includes("3루타")) return 3;
  if (detail.includes("2루타")) return 2;
  return 1;
}

/** 한 타석 결과를 적용한 뒤의 아웃·주자·득점. 아마추어 기록용 단순 진루 규칙. */
function applyPlay(outs: number, bases: Bases, ev: GameEvent): { outs: number; bases: Bases; runs: number } {
  const [b1, b2, b3] = bases;
  switch (ev.result) {
    case "K":
      return { outs: outs + 1, bases, runs: 0 };
    case "OUT":
      if (ev.detail.includes("병살") && b1) return { outs: outs + 2, bases: [false, b2, b3], runs: 0 };
      return { outs: outs + 1, bases, runs: 0 };
    case "BB": {
      // 밀어내기: 앞 베이스가 차 있을 때만 진루
      if (!b1) return { outs, bases: [true, b2, b3], runs: 0 };
      if (!b2) return { outs, bases: [true, true, b3], runs: 0 };
      if (!b3) return { outs, bases: [true, true, true], runs: 0 };
      return { outs, bases: [true, true, true], runs: 1 };
    }
    case "HIT": {
      const n = hitBases(ev.detail);
      let runs = 0;
      const next: Bases = [false, false, false];
      [b1, b2, b3].forEach((on, i) => {
        if (!on) return;
        const to = i + 1 + n; // 1루=1
        if (to >= 4) runs++;
        else next[to - 1] = true;
      });
      if (n >= 4) runs++;
      else next[n - 1] = true;
      return { outs, bases: next, runs };
    }
  }
}

export function simulate(game: LiveGame): GameState {
  let inning = 1;
  let half: Half = "초";
  let outs = 0;
  let bases: Bases = [false, false, false];
  const order = { away: 0, home: 0 };
  const lineScore = { away: [0], home: [] as number[] };
  const totals = { away: { R: 0, H: 0, BB: 0 }, home: { R: 0, H: 0, BB: 0 } };
  const plays: PlayLog[] = [];

  for (const ev of game.events) {
    const batting = half === "초" ? "away" : "home";
    const fielding = half === "초" ? game.home : game.away;
    const team = game[batting];
    const idx = order[batting] % 9;
    const batter = `${idx + 1}번 ${team.lineup[idx]}`;

    const after = applyPlay(outs, bases, ev);
    plays.push({
      id: ev.id,
      eventId: ev.id,
      gameId: game.gameId,
      pitcherId: fielding.pitcherId,
      inning,
      half,
      outs: outs as 0 | 1 | 2,
      runners: basesToRunners(bases),
      batter,
      result: ev.result,
      detail: ev.detail,
      videoTime: ev.videoTime,
      source: ev.source,
      runs: after.runs,
      outsAfter: Math.min(after.outs, 3),
      basesAfter: after.bases,
    });

    order[batting]++;
    const line = lineScore[batting];
    line[line.length - 1] += after.runs;
    totals[batting].R += after.runs;
    if (ev.result === "HIT") totals[batting].H++;
    if (ev.result === "BB") totals[batting].BB++;

    outs = after.outs;
    bases = after.bases;
    if (outs >= 3) {
      outs = 0;
      bases = [false, false, false];
      if (half === "초") {
        half = "말";
        lineScore.home.push(0);
      } else {
        half = "초";
        inning++;
        lineScore.away.push(0);
      }
    }
  }

  const batting = half === "초" ? "away" : "home";
  const idx = order[batting] % 9;
  return {
    inning,
    half,
    outs,
    bases,
    batter: `${idx + 1}번 ${game[batting].lineup[idx]}`,
    pitcherId: (half === "초" ? game.home : game.away).pitcherId,
    lineScore,
    totals,
    plays,
  };
}

export type PitcherLine = { outs: number; batters: number; H: number; BB: number; K: number; R: number };

export function pitcherLine(plays: PlayLog[], pitcherId: string): PitcherLine {
  const mine = plays.filter((p) => p.pitcherId === pitcherId);
  return {
    outs: mine.reduce((s, p) => s + (p.outsAfter - p.outs), 0),
    batters: mine.length,
    H: mine.filter((p) => p.result === "HIT").length,
    BB: mine.filter((p) => p.result === "BB").length,
    K: mine.filter((p) => p.result === "K").length,
    R: mine.reduce((s, p) => s + p.runs, 0),
  };
}

export function formatInnings(outs: number) {
  const full = Math.floor(outs / 3);
  const rest = outs % 3;
  return rest === 0 ? `${full}` : `${full === 0 ? "" : full}${rest === 1 ? "⅓" : "⅔"}`;
}
