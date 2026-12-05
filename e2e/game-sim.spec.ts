import { expect, test } from "@playwright/test";
import { LIVE_GAME } from "../src/data/demo";
import { pitcherLine, simulate } from "../src/lib/game-sim";

test("데모 경기를 재생하면 스코어와 현재 상황이 맞다", () => {
  const s = simulate(LIVE_GAME);
  expect([s.inning, s.half, s.outs]).toEqual([4, "초", 1]);
  expect(s.batter).toBe("8번 오세훈");
  expect(s.totals.away).toEqual({ R: 1, H: 4, BB: 3 });
  expect(s.totals.home).toEqual({ R: 3, H: 4, BB: 1 });
  expect(s.lineScore).toEqual({ away: [0, 0, 1, 0], home: [1, 0, 2] });
  expect(pitcherLine(s.plays, "p1")).toEqual({ outs: 10, batters: 16, H: 4, BB: 3, K: 5, R: 1 });
});

test("밀어내기와 장타 진루", () => {
  const ev = (result: "BB" | "HIT", detail: string) => ({ id: detail + Math.random(), result, detail, videoTime: null, source: "recorder" as const });
  const loaded = simulate({ ...LIVE_GAME, events: [ev("BB", "볼넷"), ev("BB", "볼넷"), ev("BB", "볼넷"), ev("BB", "볼넷")] });
  expect(loaded.totals.away.R).toBe(1);
  expect(loaded.bases).toEqual([true, true, true]);
  const hr = simulate({ ...LIVE_GAME, events: [ev("BB", "볼넷"), ev("HIT", "2루타"), ev("HIT", "홈런")] });
  expect(hr.totals.away.R).toBe(3);
  expect(hr.bases).toEqual([false, false, false]);
});
