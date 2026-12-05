import { expect, test, type Page } from "@playwright/test";

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

// 심사 제출용 핵심 플로우 3단계 (docs/RUBRIC.md와 같게 유지)
test("핵심 플로우: 체험하기 → 주자 있을 때 → 장면 재생", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/");

  // 1. 첫 화면에서 '예시 데이터로 체험하기'
  await page.getByRole("link", { name: "예시 데이터로 체험하기" }).click();
  await expect(page).toHaveURL(/\/scout/);

  // 2. '주자 있을 때' 조건 선택 (기본: 최근 3경기, 삼진·볼넷)
  await page.getByRole("button", { name: "주자 있을 때" }).click();
  const kang = page.getByRole("region", { name: "강태윤" });
  const lee = page.getByRole("region", { name: "이도현" });
  await expect(kang).toContainText("조건에 맞는 타석 5개 중 영상 연결 3개");
  await expect(lee).toContainText("조건에 맞는 타석 4개 중 영상 연결 2개");

  // 3. 강태윤의 첫 영상 타석을 누르면 그 장면부터 재생
  await kang.getByRole("button", { name: /장면 재생/ }).first().click();
  await expect(page.getByText("재생 중: 강태윤")).toBeVisible();
  await expect(page.locator("video")).toHaveAttribute("src", "/videos/game1.mp4");

  await page.screenshot({ path: testInfo.outputPath("scout.png"), fullPage: true });
  expect(errors).toEqual([]);
});

test("기록원 입력이 스카우트 화면에 바로 붙는다", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/record");
  await page.getByPlaceholder("예: 3회 초 2아웃 주자 1·3루, 6번 이재원 헛스윙 삼진").fill("3회 초 2아웃 주자 1·3루, 6번 이재원 헛스윙 삼진");
  await page.getByPlaceholder("영상 시점 (예: 1:45)").fill("1:45");
  await page.getByRole("button", { name: "AI로 기록 정리하기" }).click();

  const card = page.getByRole("region", { name: "정리된 기록" });
  await expect(card.getByRole("button", { name: "삼진", pressed: true })).toBeVisible();
  await expect(card.getByRole("button", { name: "1·3루", pressed: true })).toBeVisible();

  await card.getByRole("button", { name: "저장하고 스카우트 화면에서 보기" }).click();
  await expect(page).toHaveURL(/\/scout\?new=/);
  const kang = page.getByRole("region", { name: "강태윤" });
  await expect(kang.getByText("방금 기록")).toBeVisible();
  await expect(kang).toContainText("조건에 맞는 타석 7개 중 영상 연결 4개");
  expect(errors).toEqual([]);
});

test("모든 입력 칸에 placeholder가 있다", async ({ page }) => {
  for (const path of ["/", "/scout", "/record"]) {
    await page.goto(path);
    const missing = await page.locator("input:not([type=hidden]):not([placeholder]), textarea:not([placeholder])").count();
    expect(missing, path).toBe(0);
  }
});
