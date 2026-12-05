import { expect, test } from "@playwright/test";
import { CANDIDATES, LIVE_GAME, PAST_PLATE_APPEARANCES } from "../src/data/demo";
import { dropDuplicatePaResults, pitcherLine, simulate, type GameEvent, type PitchType, type RunnerMove } from "../src/lib/game-sim";
import type { ResultType } from "../src/lib/types";

let n = 0;
const meta = () => ({ id: `t${++n}`, videoTime: null, source: "recorder" as const });
const pa = (result: ResultType, detail: string, moves?: RunnerMove[]): GameEvent => ({ ...meta(), kind: "pa", result, detail, moves });
const pitch = (p: PitchType): GameEvent => ({ ...meta(), kind: "pitch", pitch: p });
const run = (play: "stolen_base" | "wild_pitch" | "balk" | "caught_stealing", moves?: RunnerMove[]): GameEvent => ({ ...meta(), kind: "running", play, detail: play, moves });
// 규칙 테스트는 같은 두 팀으로 1회초부터 새로 시작한다
const game = (events: GameEvent[]) => simulate({ ...LIVE_GAME, start: undefined, events });
const [kimJiyul, kimMinchan] = CANDIDATES;

test("실제 경기(KBSA 기록)를 6회초부터 재생하면 9회말 1사 1·2루, 1-1이다", () => {
  const s = simulate(LIVE_GAME);
  expect([s.inning, s.half, s.outs, s.balls, s.strikes]).toEqual([9, "말", 1, 0, 0]);
  expect(s.batter).toBe("5번 오유찬");
  expect(s.bases).toEqual(["신지호", "배정호", null]);
  // KBSA 박스스코어: 강릉고 5안타 3볼넷, 충암고는 9회말 1사까지 7안타
  expect(s.totals.away).toEqual({ R: 1, H: 5, BB: 3 });
  expect(s.totals.home).toEqual({ R: 1, H: 7, BB: 0 });
  expect(s.lineScore).toEqual({ away: [1, 0, 0, 0, 0, 0, 0, 0, 0], home: [0, 0, 0, 0, 0, 0, 1, 0, 0] });
  // 6회부터의 투수 기록. 5회까지(과거 타석)와 합치면 KBSA 경기 기록과 같다
  expect(pitcherLine(s, kimJiyul.id)).toEqual({ outs: 12, batters: 15, H: 1, BB: 2, K: 7, R: 0 });
  expect(pitcherLine(s, kimMinchan.id)).toEqual({ outs: 10, batters: 14, H: 5, BB: 0, K: 3, R: 1 });
  const past = (id: string) => PAST_PLATE_APPEARANCES.filter((p) => p.pitcherId === id);
  expect(past(kimJiyul.id).map((p) => p.result)).toEqual(["OUT", "K"]);
  expect(past(kimMinchan.id).map((p) => p.result)).toEqual(["OUT"]);
});

test("기록원이 남은 두 타석(볼넷·밀어내기 볼넷)을 넣으면 충암고 2-1 끝내기", () => {
  const s = simulate({ ...LIVE_GAME, events: [...LIVE_GAME.events, pa("BB", "볼넷"), pa("BB", "밀어내기 볼넷")] });
  expect(s.totals.home.R).toBe(2);
  expect(s.lineScore.home.at(-1)).toBe(1);
  expect(pitcherLine(s, kimMinchan.id)).toMatchObject({ batters: 16, BB: 2, R: 2 });
});

test("볼 4개면 볼넷, 스트라이크 3개면 삼진, 2스트라이크 파울은 카운트 유지", () => {
  const walk = game([pitch("ball"), pitch("ball"), pitch("ball"), pitch("ball")]);
  expect(walk.plays[0]).toMatchObject({ result: "BB", detail: "볼넷" });
  expect(walk.bases[0]).toBe("전나엘");

  const k = game([pitch("called_strike"), pitch("foul"), pitch("foul"), pitch("foul"), pitch("swinging_strike")]);
  expect(k.plays[0]).toMatchObject({ result: "K", detail: "헛스윙 삼진" });
  expect([k.outs, k.balls, k.strikes]).toEqual([1, 0, 0]);
});

test("말한 주자 이동이 기본 진루보다 우선한다", () => {
  // 1루 주자가 단타에 3루까지
  const s = game([pa("BB", "볼넷"), pa("HIT", "우전 안타", [{ from: "1", to: "3" }])]);
  expect(s.bases).toEqual(["최윤우", null, "전나엘"]);
  // 1루 주자가 2루타에 홈인
  const s2 = game([pa("BB", "볼넷"), pa("HIT", "좌중간 2루타", [{ from: "1", to: "H" }])]);
  expect(s2.totals.away.R).toBe(1);
  expect(s2.bases).toEqual([null, "최윤우", null]);
});

test("도루·폭투·보크·도루 실패", () => {
  const steal = game([pa("BB", "볼넷"), run("stolen_base")]);
  expect(steal.bases).toEqual([null, "전나엘", null]);
  const wp = game([pa("BB", "볼넷"), pa("BB", "볼넷"), run("wild_pitch")]);
  expect(wp.bases).toEqual([null, "최윤우", "전나엘"]);
  const balk = game([pa("HIT", "3루타"), run("balk")]);
  expect(balk.totals.away.R).toBe(1);
  const cs = game([pa("BB", "볼넷"), run("caught_stealing", [{ from: "1", to: "OUT" }])]);
  expect([cs.outs, cs.bases[0]]).toEqual([1, null]);
  // 주루 플레이 중 타석은 그대로 (볼카운트 유지)
  const mid = game([pa("BB", "볼넷"), pitch("ball"), run("stolen_base"), pitch("called_strike")]);
  expect([mid.batter, mid.balls, mid.strikes]).toEqual(["2번 최윤우", 1, 1]);
});

test("세 번째 아웃이면 공수 교대", () => {
  const s = game([pa("K", "삼진"), pa("K", "삼진"), pa("BB", "볼넷"), run("caught_stealing", [{ from: "1", to: "OUT" }])]);
  expect([s.inning, s.half, s.outs]).toEqual([1, "말", 0]);
  expect(s.batter).toBe("1번 장민제");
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
