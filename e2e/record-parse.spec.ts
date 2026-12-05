import { expect, test } from "@playwright/test";
import { parseEventsByRule } from "../src/lib/record-parse";
import type { Bases } from "../src/lib/game-sim";

const on1: Bases = ["박준", null, null];
const empty: Bases = [null, null, null];

// Gemini·Claude 없이도 기본 문장이 구조화되는지 (CI는 이 경로)
test("투구 나열", () => {
  expect(parseEventsByRule("볼, 볼, 파울", { bases: empty }).map((e) => e.pitch)).toEqual(["ball", "ball", "foul"]);
  expect(parseEventsByRule("볼넷", { bases: empty })[0]).toMatchObject({ kind: "pa", result: "BB" });
});

test("주루 플레이", () => {
  expect(parseEventsByRule("2루 도루 성공", { bases: on1 })[0]).toMatchObject({ kind: "running", play: "stolen_base", moves: [{ from: "1", to: "2" }] });
  expect(parseEventsByRule("2루 도루 실패", { bases: on1 })[0]).toMatchObject({ play: "caught_stealing", moves: [{ from: "1", to: "OUT" }] });
  expect(parseEventsByRule("1루 견제사", { bases: on1 })[0]).toMatchObject({ play: "pickoff", moves: [{ from: "1", to: "OUT" }] });
  expect(parseEventsByRule("보크", { bases: on1 })[0]).toMatchObject({ play: "balk", moves: [] });
});

test("타석 결과와 말한 주자 이동", () => {
  expect(parseEventsByRule("좌중간 2루타, 1루 주자 홈인", { bases: on1 })[0]).toMatchObject({
    kind: "pa",
    result: "HIT",
    detail: "좌중간 2루타",
    moves: [{ from: "1", to: "H" }],
  });
  expect(parseEventsByRule("유격수 땅볼, 1루 주자 2루에서 아웃", { bases: on1 })[0]).toMatchObject({ result: "OUT", detail: "유격수 땅볼" });
  expect(parseEventsByRule("몸에 맞는 공", { bases: empty })[0]).toMatchObject({ result: "BB", detail: "몸에 맞는 공" });
});
