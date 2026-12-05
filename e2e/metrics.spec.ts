import { expect, test } from "@playwright/test";
import { computeMetrics } from "../src/lib/scout/metrics";

test("지표 계산: 30.1이닝 41K 6BB 22H 7ER", () => {
  // 30.1이닝 = 91아웃 = 30.333이닝
  const m = computeMetrics({ outs: 91, so: 41, bb: 6, h: 22, er: 7 });
  expect(m.inningsLabel).toBe("30.1");
  expect(m.k9).toBe(12.16); // 41*27/91 = 12.164…
  expect(m.bb9).toBe(1.78); // 6*27/91 = 1.780…
  expect(m.era).toBe(2.08); // 7*27/91 = 2.076…
  expect(m.kbb).toBe(6.83); // 41/6
  expect(m.whip).toBe(0.92); // 28*3/91 = 0.923…
});

test("지표 계산: 정수 이닝과 경계값", () => {
  const m = computeMetrics({ outs: 27, so: 9, bb: 0, h: 9, er: 3 });
  expect(m).toMatchObject({ inningsLabel: "9", k9: 9, bb9: 0, era: 3, whip: 1, kbb: null });
  const zero = computeMetrics({ outs: 0, so: 0, bb: 1, h: 2, er: 2 });
  expect(zero).toMatchObject({ k9: null, bb9: null, era: null, whip: null, kbb: 0 });
});

test("같은 입력이면 항상 같은 결과", () => {
  const p = { outs: 56, so: 20, bb: 4, h: 15, er: 5 };
  expect(computeMetrics(p)).toEqual(computeMetrics({ ...p }));
});
