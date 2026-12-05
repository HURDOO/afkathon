import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { importPlayersCsv, inningsToOuts, outsToLabel } from "../src/lib/scout/csv";

test("이닝 표기 변환: 12.1 = 37아웃, 12.2 = 38아웃", () => {
  expect(inningsToOuts("12")).toBe(36);
  expect(inningsToOuts("12.1")).toBe(37);
  expect(inningsToOuts("12.2")).toBe(38);
  expect(inningsToOuts("12.3")).toBeNull();
  expect(inningsToOuts("abc")).toBeNull();
  expect(outsToLabel(37)).toBe("12.1");
  expect(outsToLabel(36)).toBe("12");
});

test("CSV 임포트: 픽스처는 모두 읽히고 잘못된 행은 이유와 함께 건너뛴다", () => {
  const { players, errors } = importPlayersCsv(readFileSync("fixtures/players.csv", "utf8"));
  expect(errors).toEqual([]);
  expect(players).toHaveLength(7);
  expect(players[0]).toMatchObject({ name: "테스트투수01", grade: 2, throws: "R", outs: 91, so: 41 });

  const bad = importPlayersCsv(
    "name,school,grade,throws,games,innings,so,bb,h,er,source_url\n" +
      '"테스트, 투수",테스트고,2,R,1,3.2,1,1,1,0,https://example.com/a\n' +
      "테스트투수X,테스트고,4,S,1,3.5,1,1,1,0,ftp://x\n",
  );
  expect(bad.players.map((p) => p.name)).toEqual(["테스트, 투수"]);
  expect(bad.errors[0]).toMatch(/^3행: .*throws.*innings.*grade.*source_url/);
});

test("실데이터 CSV는 헤더가 맞고 픽스처 이름이 섞이지 않았다", () => {
  const text = readFileSync("data/players.csv", "utf8");
  expect(text.split("\n")[0].trim()).toBe("name,school,grade,throws,games,innings,so,bb,h,er,source_url");
  expect(text).not.toContain("테스트투수");
});
