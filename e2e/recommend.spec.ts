import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { SavedAnalysis } from "../src/lib/scout/analysis";
import { importPlayersCsv } from "../src/lib/scout/csv";
import { validateCriteria, type Criteria } from "../src/lib/scout/criteria";
import { diffRankings, recommend } from "../src/lib/scout/recommend";

const { players } = importPlayersCsv(readFileSync("fixtures/players.csv", "utf8"));
const criteria: Criteria = validateCriteria({
  required: { minGrade: null, maxGrade: 2, throws: "R", minInnings: 10 },
  preferences: [{ key: "control", weight: 40 }, { key: "strikeout", weight: 40 }, { key: "delivery_consistency", weight: 20 }],
  summary: "",
});

test("필수 조건 필터와 최소 이닝", () => {
  const r = recommend(players, criteria, []);
  // 2학년 이하 우완: 01,02,05,06,07 / 06은 7.1이닝이라 제외
  expect(r.eligibleBeforeSample).toBe(5);
  expect(r.excludedSmallSample).toBe(1);
  expect(r.ranked.map((e) => e.name)).toEqual(["테스트투수01", "테스트투수07", "테스트투수02", "테스트투수05"]);
});

test("영상 데이터가 없으면 해당 항목은 미측정, 점수에 넣지 않는다", () => {
  const top = recommend(players, criteria, []).ranked[0];
  const video = top.prefs.find((p) => p.key === "delivery_consistency")!;
  expect(video.score).toBeNull();
  expect(top.coverage).toBe(80);
  // K/9 1위(100) + BB/9 2위(66.7) → 미측정 항목 빼고 가중 평균
  expect(top.score).toBe(83.4);
});

test("새 영상 분석이 들어오면 순위·사유 지문이 바뀐다", () => {
  const before = recommend(players, criteria, []).ranked;
  const p7 = players.find((p) => p.name === "테스트투수07")!;
  const analysis: SavedAnalysis = {
    id: "a1", videoId: "v", videoSrc: "/v.mp4", videoTitle: "v", playerId: p7.id, playerName: p7.name, createdAt: "2026-12-05T00:00:00Z", engine: "test",
    result: {
      pitches: [{ start: 1, end: 3, setup: "세트포지션", armSlot: "스리쿼터", note: "" }],
      delivery: { summary: "", evidence: [] },
      weightTransfer: { rating: "안정", summary: "", evidence: [] },
      consistency: { rating: "높음", summary: "세 장면 동작이 거의 같음", evidence: [{ start: 1, end: 3 }] },
      limitations: [],
    },
  };
  const after = recommend(players, criteria, [analysis]).ranked;
  expect(after.find((e) => e.name === "테스트투수07")!.coverage).toBe(100);
  const changes = diffRankings(before, after);
  const c7 = changes.find((c) => c.name === "테스트투수07")!;
  expect(c7.reasonChanged).toBe(true);
  expect(c7.scoreAfter).toBeGreaterThan(c7.scoreBefore!);
  expect(changes.find((c) => c.name === "테스트투수02")!.reasonChanged).toBe(false);
  // 결정적: 같은 입력 → 같은 결과
  expect(recommend(players, criteria, [analysis])).toEqual(recommend(players, criteria, [analysis]));
});

test("조건 JSON 검증: 잘못된 값은 거절, 가중치는 합 100으로 정규화", () => {
  expect(() => validateCriteria({ required: { throws: "X" }, preferences: [] })).toThrow(/throws/);
  expect(() => validateCriteria({ required: {}, preferences: [{ key: "speed", weight: 1 }] })).toThrow(/speed/);
  const c = validateCriteria({ required: {}, preferences: [{ key: "control", weight: 1 }, { key: "strikeout", weight: 1 }, { key: "traffic", weight: 1 }] });
  expect(c.preferences.map((p) => p.weight)).toEqual([34, 33, 33]);
  expect(c.required.minInnings).toBe(10);
  // 선호 조건이 없으면 오류 대신 기본 가중치
  const d = validateCriteria({ required: { throws: "L" }, preferences: [], summary: "좌완 투수" });
  expect(d.preferences.map((p) => p.key)).toEqual(["control", "strikeout", "run_prevention"]);
  expect(d.summary).toContain("기본 가중치");
});
