import { expect, test } from "@playwright/test";
import { LIVE_GAME } from "../src/data/demo";
import { dropDuplicatePaResults, pitcherLine, simulate, type GameEvent, type PitchType, type RunnerMove } from "../src/lib/game-sim";
import type { ResultType } from "../src/lib/types";

let n = 0;
const meta = () => ({ id: `t${++n}`, videoTime: null, source: "recorder" as const });
const pa = (result: ResultType, detail: string, moves?: RunnerMove[]): GameEvent => ({ ...meta(), kind: "pa", result, detail, moves });
const pitch = (p: PitchType): GameEvent => ({ ...meta(), kind: "pitch", pitch: p });
const run = (play: "stolen_base" | "wild_pitch" | "balk" | "caught_stealing", moves?: RunnerMove[]): GameEvent => ({ ...meta(), kind: "running", play, detail: play, moves });
const game = (events: GameEvent[]) => simulate({ ...LIVE_GAME, events });

test("데모 경기를 재생하면 스코어·볼카운트·현재 상황이 맞다", () => {
  const s = simulate(LIVE_GAME);
  expect([s.inning, s.half, s.outs, s.balls, s.strikes]).toEqual([4, "초", 1, 1, 2]);
  expect(s.batter).toBe("8번 오세훈");
  expect(s.totals.away).toEqual({ R: 1, H: 4, BB: 3 });
  expect(s.totals.home).toEqual({ R: 3, H: 4, BB: 1 });
  expect(s.lineScore).toEqual({ away: [0, 0, 1, 0], home: [1, 0, 2] });
  expect(pitcherLine(s, "p1")).toEqual({ outs: 10, batters: 16, H: 4, BB: 3, K: 5, R: 1 });
  // 1회초 첫 타석은 5구째 볼로 볼넷 처리
  expect(s.plays[0]).toMatchObject({ result: "BB", balls: 4, strikes: 1 });
  expect(s.plays[0].pitches).toHaveLength(5);
});

test("볼 4개면 볼넷, 스트라이크 3개면 삼진, 2스트라이크 파울은 카운트 유지", () => {
  const walk = game([pitch("ball"), pitch("ball"), pitch("ball"), pitch("ball")]);
  expect(walk.plays[0]).toMatchObject({ result: "BB", detail: "볼넷" });
  expect(walk.bases[0]).toBe("서지호");

  const k = game([pitch("called_strike"), pitch("foul"), pitch("foul"), pitch("foul"), pitch("swinging_strike")]);
  expect(k.plays[0]).toMatchObject({ result: "K", detail: "헛스윙 삼진" });
  expect([k.outs, k.balls, k.strikes]).toEqual([1, 0, 0]);
});

test("말한 주자 이동이 기본 진루보다 우선한다", () => {
  // 1루 주자가 단타에 3루까지
  const s = game([pa("BB", "볼넷"), pa("HIT", "우전 안타", [{ from: "1", to: "3" }])]);
  expect(s.bases).toEqual(["정우진", null, "서지호"]);
  // 1루 주자가 2루타에 홈인
  const s2 = game([pa("BB", "볼넷"), pa("HIT", "좌중간 2루타", [{ from: "1", to: "H" }])]);
  expect(s2.totals.away.R).toBe(1);
  expect(s2.bases).toEqual([null, "정우진", null]);
});

test("도루·폭투·보크·도루 실패", () => {
  const steal = game([pa("BB", "볼넷"), run("stolen_base")]);
  expect(steal.bases).toEqual([null, "서지호", null]);
  const wp = game([pa("BB", "볼넷"), pa("BB", "볼넷"), run("wild_pitch")]);
  expect(wp.bases).toEqual([null, "정우진", "서지호"]);
  const balk = game([pa("HIT", "3루타"), run("balk")]);
  expect(balk.totals.away.R).toBe(1);
  const cs = game([pa("BB", "볼넷"), run("caught_stealing", [{ from: "1", to: "OUT" }])]);
  expect([cs.outs, cs.bases[0]]).toEqual([1, null]);
  // 주루 플레이 중 타석은 그대로 (볼카운트 유지)
  const mid = game([pa("BB", "볼넷"), pitch("ball"), run("stolen_base"), pitch("called_strike")]);
  expect([mid.batter, mid.balls, mid.strikes]).toEqual(["2번 정우진", 1, 1]);
});

test("세 번째 아웃이면 공수 교대", () => {
  const s = game([pa("K", "삼진"), pa("K", "삼진"), pa("BB", "볼넷"), run("caught_stealing", [{ from: "1", to: "OUT" }])]);
  expect([s.inning, s.half, s.outs]).toEqual([1, "말", 0]);
  expect(s.batter).toBe("1번 이준혁");
});

test("투구로 끝난 삼진 뒤의 중복 삼진 기록은 뺀다", () => {
  const base = { ...LIVE_GAME, events: [pitch("called_strike"), pitch("called_strike")] };
  const drafts = dropDuplicatePaResults(base, [
    { kind: "running", play: "wild_pitch", detail: "폭투", moves: [] },
    { kind: "pitch", pitch: "swinging_strike" },
    { kind: "pa", result: "K", detail: "헛스윙 삼진", moves: [] },
  ]);
  expect(drafts.map((d) => d.kind)).toEqual(["running", "pitch"]);
  // 투구로 끝나지 않았으면 그대로 둔다
  const keep = dropDuplicatePaResults(LIVE_GAME, [{ kind: "pitch", pitch: "ball" }, { kind: "pa", result: "K", detail: "삼진", moves: [] }]);
  expect(keep).toHaveLength(2);
});
