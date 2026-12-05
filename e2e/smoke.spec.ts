import { expect, test, type Page } from "@playwright/test";

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

// 심사 제출용 핵심 플로우 3단계 (docs/RUBRIC.md와 같게 유지)
test("핵심 플로우: 체험하기 → 위기 상황 프리셋 → 장면 재생", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/");

  // 1. 첫 화면에서 '예시 데이터로 체험하기'
  await page.getByRole("link", { name: "예시 데이터로 체험하기" }).click();
  await expect(page).toHaveURL(/\/scout/);

  // 2. '위기 상황의 삼진·볼넷' 선택
  await page.getByRole("button", { name: /위기 상황의 삼진·볼넷/ }).click();
  const kang = page.getByRole("region", { name: "강태윤" });
  const lee = page.getByRole("region", { name: "이도현" });
  await expect(kang).toContainText("조건에 맞는 타석 7개 중 영상 연결 5개");
  await expect(lee).toContainText("조건에 맞는 타석 4개 중 영상 연결 2개");

  // 3. 강태윤의 첫 장면 보기
  await kang.getByRole("button", { name: /장면 보기/ }).first().click();
  await expect(page.getByText("재생 중: 강태윤")).toBeVisible();
  await expect(page.locator("video")).toHaveAttribute("src", "/videos/game1.mp4");

  await page.screenshot({ path: testInfo.outputPath("scout.png"), fullPage: true });
  expect(errors).toEqual([]);
});

test("경기 기록: 버튼 한 번으로 상황이 바뀌고 스카우트 화면에 붙는다", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/record");

  const situation = page.getByRole("region", { name: "현재 상황" });
  await expect(situation).toContainText("4회초");
  await expect(situation).toContainText("8번 오세훈");
  await expect(page.getByRole("region", { name: "스코어보드" })).toContainText("한강 블루윙스");
  await page.screenshot({ path: testInfo.outputPath("record.png"), fullPage: true });

  await page.getByRole("button", { name: "볼넷", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("8번 오세훈 볼넷 기록됨 · 영상 2:58에 연결");
  await expect(situation).toContainText("9번 임도윤");

  // 말로 기록 (CI에는 Gemini 키가 없어 규칙 파서로 처리)
  await page.getByPlaceholder("예: 우중간 2루타").fill("우중간 2루타");
  await page.getByRole("button", { name: "AI로 기록" }).click();
  await expect(page.getByRole("status")).toContainText("9번 임도윤 2루타 기록됨");
  await expect(page.getByRole("region", { name: "4회초" })).toContainText("AI 기록: “우중간 2루타”");

  // 취소하면 직전 상태로
  await page.getByRole("button", { name: "취소" }).click();
  await expect(situation).toContainText("9번 임도윤");

  await expect(page.getByRole("status")).toContainText("마지막 기록을 취소했습니다");

  // 영상 시점을 직접 넣고 기록 → 스카우트 화면으로 이동
  await page.getByPlaceholder("영상 시점 (예: 2:58)").fill("2:50");
  await page.getByRole("button", { name: "헛스윙 삼진" }).click();
  await page.getByRole("link", { name: /스카우트 화면에서 이 장면 보기/ }).click();
  await expect(page).toHaveURL(/\/scout\?new=/);
  await expect(page.getByRole("region", { name: "강태윤" }).getByText("방금 기록")).toBeVisible();
  expect(errors).toEqual([]);
});

test("모든 입력 칸에 placeholder가 있다", async ({ page }) => {
  for (const path of ["/", "/scout", "/record"]) {
    await page.goto(path);
    const missing = await page.locator("input:not([type=hidden]):not([placeholder]), textarea:not([placeholder])").count();
    expect(missing, path).toBe(0);
  }
});
