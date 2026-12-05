import { expect, test } from "@playwright/test";

// 콘솔 에러 0개 + 첫 화면에 '예시 데이터로 체험하기' 버튼이 보이는지 확인.
// 핵심 플로우가 정해지면 제출할 3단계를 그대로 이 파일에 옮긴다.
test("첫 화면이 에러 없이 뜨고 체험 버튼이 있다", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await expect(page.getByRole("link", { name: "예시 데이터로 체험하기" })).toHaveAttribute("href", "/scoutline");

  await page.screenshot({ path: testInfo.outputPath("home.png"), fullPage: true });
  expect(errors).toEqual([]);
});

test("모든 입력 칸에 placeholder가 있다", async ({ page }) => {
  await page.goto("/");
  const missing = await page
    .locator("input:not([type=hidden]):not([placeholder]), textarea:not([placeholder])")
    .count();
  expect(missing).toBe(0);
});
