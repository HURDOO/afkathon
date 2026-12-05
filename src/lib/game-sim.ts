import type { PlateAppearance, ResultType, Runners, Source } from "@/lib/types";

// 경기 기록의 단일 원천: 이벤트(투구·타석 결과·주루 플레이)를 순서대로 재생해서
// 볼카운트·주자·점수·투수 기록·스카우트용 타석 목록을 모두 계산한다.

export type Half = "초" | "말";
export type BaseKey = "1" | "2" | "3";
export type MoveFrom = "B" | BaseKey; // B = 타자
export type MoveTo = BaseKey | "H" | "OUT";
export type RunnerMove = { from: MoveFrom; to: MoveTo };

export type PitchType = "ball" | "called_strike" | "swinging_strike" | "foul";
export type RunningPlay =
  | "stolen_base"
  | "caught_stealing"
  | "wild_pitch"
  | "passed_ball"
  | "balk"
  | "pickoff"
  | "error"
  | "other";

type EventBase = { id: string; videoTime: number | null; source: Source; rawText?: string; batch?: string };

export type GameEvent =
  | (EventBase & { kind: "pitch"; pitch: PitchType })
  | (EventBase & { kind: "pa"; result: ResultType; detail: string; moves?: RunnerMove[] })
  | (EventBase & { kind: "running"; play: RunningPlay; detail: string; moves?: RunnerMove[] });

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** 저장 전(아이디 없는) 이벤트 */
export type DraftEvent = DistributiveOmit<GameEvent, "id">;
/** 영상 시점·출처를 붙이기 전, 기록 내용만 있는 이벤트 */
export type PlayDraft = DistributiveOmit<GameEvent, "id" | "videoTime" | "source" | "rawText" | "batch">;

export type TeamSide = { name: string; lineup: string[]; pitcherId: string };
export type LiveGame = { gameId: string; away: TeamSide; home: TeamSide; events: GameEvent[] };

/** 베이스별 주자 이름 (null = 비어 있음) */
export type Bases = [string | null, string | null, string | null];

export const PITCH_LABEL: Record<PitchType, string> = {
  ball: "볼",
  called_strike: "스트라이크",
  swinging_strike: "헛스윙",
  foul: "파울",
};
export const RUNNING_LABEL: Record<RunningPlay, string> = {
  stolen_base: "도루",
  caught_stealing: "도루 실패",
  wild_pitch: "폭투",
  passed_ball: "포일",
  balk: "보크",
  pickoff: "견제사",
  error: "실책 진루",
  other: "주루 플레이",
};

export type PlayLog = PlateAppearance & {
  eventId: string;
  runs: number;
  outsAfter: number;
  basesAfter: Bases;
  pitches: PitchType[];
  balls: number;
  strikes: number;
};

export type RunningLog = {
  eventId: string;
  inning: number;
  half: Half;
  pitcherId: string;
  play: RunningPlay;
  detail: string;
  moves: RunnerMove[];
  runnerNames: Partial<Record<MoveFrom, string>>;
  runs: number;
  outsBefore: number;
  outsAfter: number;
  rawText?: string;
};

export type FeedItem = { type: "pa"; log: PlayLog } | { type: "running"; log: RunningLog };

export type GameState = {
  inning: number;
  half: Half;
  outs: number;
  balls: number;
  strikes: number;
  pitches: PitchType[]; // 진행 중 타석의 투구
  bases: Bases;
  batter: string;
  pitcherId: string;
  lineScore: { away: number[]; home: number[] };
  totals: { away: { R: number; H: number; BB: number }; home: { R: number; H: number; BB: number } };
  plays: PlayLog[];
  feed: FeedItem[];
};

export function basesToRunners(bases: Bases): Runners {
  const key = `${bases[0] ? 1 : ""}${bases[1] ? 2 : ""}${bases[2] ? 3 : ""}`;
  const map: Record<string, Runners> = { "": "없음", "1": "1루", "2": "2루", "3": "3루", "12": "1·2루", "13": "1·3루", "23": "2·3루", "123": "만루" };
  return map[key];
}

function hitBases(detail: string) {
  if (detail.includes("홈런")) return 4;
  if (detail.includes("3루타")) return 3;
  if (detail.includes("2루타")) return 2;
  return 1;
}

const advance = (from: number, n: number): MoveTo => (from + n >= 4 ? "H" : (String(from + n) as BaseKey));

/**
 * AI·기록원이 이동을 말하지 않았을 때 쓰는 기본 이동. 확인 카드에서 고칠 수 있다.
 * 명시된 이동은 그대로 두고 빠진 주자만 채운다.
 */
export function defaultMoves(
  event: { kind: "pa"; result: ResultType; detail: string } | { kind: "running"; play: RunningPlay },
  bases: Bases,
  given: RunnerMove[] = [],
): RunnerMove[] {
  const moves = [...given];
  const has = (from: MoveFrom) => moves.some((m) => m.from === from);
  const add = (from: MoveFrom, to: MoveTo) => {
    if (!has(from)) moves.push({ from, to });
  };
  const occupied = ([1, 2, 3] as const).filter((b) => bases[b - 1]);

  if (event.kind === "pa") {
    switch (event.result) {
      case "K":
        add("B", "OUT");
        break;
      case "OUT":
        add("B", "OUT");
        if (event.detail.includes("병살") && bases[0]) add("1", "OUT");
        break;
      case "BB": {
        add("B", "1");
        // 밀어내기: 앞 베이스가 차 있을 때만 진루
        if (bases[0]) {
          add("1", "2");
          if (bases[1]) {
            add("2", "3");
            if (bases[2]) add("3", "H");
          }
        }
        break;
      }
      case "HIT": {
        const n = hitBases(event.detail);
        add("B", advance(0, n));
        for (const b of occupied) add(String(b) as BaseKey, advance(b, n));
        break;
      }
    }
  } else if (["wild_pitch", "passed_ball", "balk"].includes(event.play)) {
    for (const b of occupied) add(String(b) as BaseKey, advance(b, 1));
  } else if (event.play === "stolen_base" && moves.length === 0) {
    // 가장 앞선 주자 중 다음 베이스가 빈 주자가 도루했다고 가정
    const lead = [...occupied].reverse().find((b) => b === 3 || !bases[b]);
    if (lead) add(String(lead) as BaseKey, advance(lead, 1));
  }
  return moves.filter((m) => m.from === "B" || bases[Number(m.from) - 1]);
}

/** 이동을 적용한 결과. 같은 베이스에 두 주자가 겹치면 conflict */
export function applyMoves(bases: Bases, batter: string | null, moves: RunnerMove[]) {
  const next: Bases = [...bases];
  let runs = 0;
  let outs = 0;
  let conflict = false;
  const names: Partial<Record<MoveFrom, string>> = {};
  for (const m of moves) {
    const name = m.from === "B" ? batter : bases[Number(m.from) - 1];
    if (name) names[m.from] = name;
    if (m.from !== "B") next[Number(m.from) - 1] = null;
  }
  for (const m of moves) {
    const name = names[m.from];
    if (!name) continue;
    if (m.to === "H") runs++;
    else if (m.to === "OUT") outs++;
    else {
      const i = Number(m.to) - 1;
      if (next[i]) conflict = true;
      next[i] = name;
    }
  }
  return { bases: next, runs, outs, conflict, names };
}

export function simulate(game: LiveGame): GameState {
  let inning = 1;
  let half: Half = "초";
  let outs = 0;
  let bases: Bases = [null, null, null];
  let balls = 0;
  let strikes = 0;
  let pitches: PitchType[] = [];
  const order = { away: 0, home: 0 };
  const lineScore = { away: [0], home: [] as number[] };
  const totals = { away: { R: 0, H: 0, BB: 0 }, home: { R: 0, H: 0, BB: 0 } };
  const plays: PlayLog[] = [];
  const feed: FeedItem[] = [];

  const side = () => (half === "초" ? "away" : "home");
  const fielding = () => (half === "초" ? game.home : game.away);
  const currentBatter = () => {
    const idx = order[side()] % 9;
    return { label: `${idx + 1}번 ${game[side()].lineup[idx]}`, name: game[side()].lineup[idx] };
  };
  const score = (runs: number) => {
    const line = lineScore[side()];
    line[line.length - 1] += runs;
    totals[side()].R += runs;
  };
  const endHalfIfNeeded = () => {
    if (outs < 3) return;
    outs = 0;
    bases = [null, null, null];
    balls = 0;
    strikes = 0;
    pitches = [];
    if (half === "초") {
      half = "말";
      lineScore.home.push(0);
    } else {
      half = "초";
      inning++;
      lineScore.away.push(0);
    }
  };

  function finishPa(ev: { id: string; result: ResultType; detail: string; moves?: RunnerMove[]; videoTime: number | null; source: Source; rawText?: string }) {
    const batter = currentBatter();
    const moves = defaultMoves({ kind: "pa", result: ev.result, detail: ev.detail }, bases, ev.moves);
    const after = applyMoves(bases, batter.name, moves);
    const log: PlayLog = {
      id: ev.id,
      eventId: ev.id,
      gameId: game.gameId,
      pitcherId: fielding().pitcherId,
      inning,
      half,
      outs: outs as 0 | 1 | 2,
      runners: basesToRunners(bases),
      batter: batter.label,
      result: ev.result,
      detail: ev.detail,
      videoTime: ev.videoTime,
      source: ev.source,
      runs: after.runs,
      outsAfter: Math.min(outs + after.outs, 3),
      basesAfter: after.bases,
      pitches,
      balls,
      strikes,
    };
    plays.push(log);
    feed.push({ type: "pa", log });
    order[side()]++;
    score(after.runs);
    if (ev.result === "HIT") totals[side()].H++;
    if (ev.result === "BB") totals[side()].BB++;
    outs += after.outs;
    bases = after.bases;
    balls = 0;
    strikes = 0;
    pitches = [];
    endHalfIfNeeded();
  }

  for (const ev of game.events) {
    if (ev.kind === "pitch") {
      pitches = [...pitches, ev.pitch];
      if (ev.pitch === "ball") balls++;
      else if (ev.pitch === "foul") strikes = Math.min(strikes + 1, 2);
      else strikes++;
      if (balls >= 4) finishPa({ id: ev.id, result: "BB", detail: "볼넷", videoTime: ev.videoTime, source: ev.source });
      else if (strikes >= 3)
        finishPa({ id: ev.id, result: "K", detail: ev.pitch === "swinging_strike" ? "헛스윙 삼진" : "루킹 삼진", videoTime: ev.videoTime, source: ev.source });
    } else if (ev.kind === "pa") {
      finishPa(ev);
    } else {
      const moves = defaultMoves({ kind: "running", play: ev.play }, bases, ev.moves);
      const after = applyMoves(bases, null, moves);
      feed.push({
        type: "running",
        log: {
          eventId: ev.id,
          inning,
          half,
          pitcherId: fielding().pitcherId,
          play: ev.play,
          detail: ev.detail,
          moves,
          runnerNames: after.names,
          runs: after.runs,
          outsBefore: outs,
          outsAfter: Math.min(outs + after.outs, 3),
          rawText: ev.rawText,
        },
      });
      score(after.runs);
      outs += after.outs;
      bases = after.bases;
      endHalfIfNeeded();
    }
  }

  return {
    inning,
    half,
    outs,
    balls,
    strikes,
    pitches,
    bases,
    batter: currentBatter().label,
    pitcherId: fielding().pitcherId,
    lineScore,
    totals,
    plays,
    feed,
  };
}

export type PitcherLine = { outs: number; batters: number; H: number; BB: number; K: number; R: number };

export function pitcherLine(state: GameState, pitcherId: string): PitcherLine {
  const mine = state.plays.filter((p) => p.pitcherId === pitcherId);
  const running = state.feed.flatMap((f) => (f.type === "running" && f.log.pitcherId === pitcherId ? [f.log] : []));
  return {
    outs: mine.reduce((s, p) => s + (p.outsAfter - p.outs), 0) + running.reduce((s, r) => s + (r.outsAfter - r.outsBefore), 0),
    batters: mine.length,
    H: mine.filter((p) => p.result === "HIT").length,
    BB: mine.filter((p) => p.result === "BB").length,
    K: mine.filter((p) => p.result === "K").length,
    R: mine.reduce((s, p) => s + p.runs, 0) + running.reduce((s, r) => s + r.runs, 0),
  };
}

export function formatInnings(outs: number) {
  const full = Math.floor(outs / 3);
  const rest = outs % 3;
  return rest === 0 ? `${full}` : `${full === 0 ? "" : full}${rest === 1 ? "⅓" : "⅔"}`;
}

export const BASE_LABEL: Record<MoveFrom | MoveTo, string> = { B: "타자", "1": "1루", "2": "2루", "3": "3루", H: "홈", OUT: "아웃" };

/**
 * AI가 "헛스윙 삼진"을 투구(헛스윙)와 타석 결과(삼진)로 두 번 넣는 경우가 있다.
 * 투구로 이미 타석이 끝났는데 바로 뒤에 같은 결과의 타석 기록이 오면 중복이므로 뺀다.
 */
export function dropDuplicatePaResults(game: LiveGame, drafts: PlayDraft[]): PlayDraft[] {
  const kept: PlayDraft[] = [];
  let endedBy: ResultType | null = null;
  for (const d of drafts) {
    if (d.kind === "pa" && endedBy && d.result === endedBy) {
      endedBy = null;
      continue;
    }
    endedBy = null;
    if (d.kind === "pitch") {
      const toEvents = (list: PlayDraft[]) => list.map((x, i) => ({ ...x, id: `n${i}`, videoTime: null, source: "recorder" }) as GameEvent);
      const before = simulate({ ...game, events: [...game.events, ...toEvents(kept)] }).plays.length;
      const after = simulate({ ...game, events: [...game.events, ...toEvents([...kept, d])] });
      if (after.plays.length > before) endedBy = after.plays.at(-1)!.result;
    }
    kept.push(d);
  }
  return kept;
}


export type LineupSlot = {
  order: number;
  name: string;
  label: string;
  status: "atbat" | "ondeck" | "wait";
  onBase: 1 | 2 | 3 | null;
  results: { inning: number; detail: string; result: ResultType }[];
};

/** 지금 공격 중인 팀의 타순: 누가 타석이고, 누가 대기이고, 누가 출루해 있는지 */
export function battingLineup(game: LiveGame, state: GameState): LineupSlot[] {
  const half = state.half;
  const team = half === "초" ? game.away : game.home;
  const current = Number(state.batter.split("번")[0]) - 1;
  return team.lineup.map((name, i) => {
    const label = `${i + 1}번 ${name}`;
    const base = state.bases.findIndex((b) => b === name);
    return {
      order: i + 1,
      name,
      label,
      status: i === current ? "atbat" : i === (current + 1) % 9 ? "ondeck" : "wait",
      onBase: base >= 0 ? ((base + 1) as 1 | 2 | 3) : null,
      results: state.plays.filter((p) => p.batter === label && p.half === half).map((p) => ({ inning: p.inning, detail: p.detail, result: p.result })),
    };
  });
}

/** 문자중계 한 줄 요약 (가장 최근 플레이 티커용) */
export function describeFeedItem(item: FeedItem): string {
  if (item.type === "pa") return `${item.log.batter} ${item.log.detail}${item.log.runs ? ` (+${item.log.runs}점)` : ""}`;
  const names = item.log.moves.map((m) => item.log.runnerNames[m.from]).filter(Boolean).join("·");
  return `${names ? `${names} ` : ""}${item.log.detail}${item.log.runs ? ` (+${item.log.runs}점)` : ""}`;
}
