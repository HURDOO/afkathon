import { expect, test } from "@playwright/test";
import { parseRecordByRule } from "../src/lib/parse-rule";

// Gemini 없이도 데모 문장이 정확히 구조화되는지 (CI에는 키가 없어 이 경로를 탄다)
test("규칙 파서가 기록원 문장을 구조화한다", () => {
  expect(parseRecordByRule("3회 초 2아웃 주자 1·3루, 6번 이재원 헛스윙 삼진")).toEqual({
    inning: 3, half: "초", outs: 2, runners: "1·3루", batter: "6번 이재원", result: "K", detail: "헛스윙 삼진",
  });
  expect(parseRecordByRule("7회말 1사 만루 밀어내기 볼넷")).toMatchObject({ inning: 7, half: "말", outs: 1, runners: "만루", result: "BB" });
  expect(parseRecordByRule("주자 2루 유격수 땅볼")).toMatchObject({ runners: "2루", result: "OUT", detail: "유격수 땅볼" });
  expect(parseRecordByRule("우중간 2루타")).toMatchObject({ batter: "", result: "HIT", detail: "2루타" });
  expect(parseRecordByRule("무사 주자 없음 좌전 안타")).toMatchObject({ outs: 0, runners: "없음", result: "HIT", detail: "좌전 안타" });
});
