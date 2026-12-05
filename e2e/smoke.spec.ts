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

test("경기 기록: 투구 버튼으로 볼카운트가 쌓이고 삼진이 스카우트 화면에 붙는다", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/record");

  const situation = page.getByRole("region", { name: "현재 상황" });
  const panel = page.getByRole("region", { name: "기록 입력" });
  await expect(situation).toContainText("4회초");
  await expect(panel.getByRole("heading")).toContainText("8번 오세훈 타석 1-2");
  await page.screenshot({ path: testInfo.outputPath("record.png"), fullPage: true });

  await panel.getByRole("button", { name: "볼", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("볼 기록됨 · 지금 4회초 1아웃 2-2");

  await panel.getByRole("button", { name: "헛스윙", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("→ 8번 오세훈 헛스윙 삼진");
  await expect(panel.getByRole("heading")).toContainText("9번 임도윤 타석 0-0");

  await page.getByRole("link", { name: /스카우트 화면에서 이 장면 보기/ }).click();
  await expect(page).toHaveURL(/\/scout\?new=/);
  await expect(page.getByRole("region", { name: "강태윤" }).getByText("방금 기록")).toBeVisible();
  expect(errors).toEqual([]);
});

test("경기 기록: 말로 기록하고 확인 카드에서 주자 이동을 고쳐 확정", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/record");
  const input = page.getByPlaceholder("예: 좌중간 2루타, 1루 주자 홈인");
  const situation = page.getByRole("region", { name: "현재 상황" });

  // 오세훈 타석을 끝내고 임도윤 출루
  await page.getByRole("button", { name: "헛스윙", exact: true }).click();
  await input.fill("우전 안타");
  await page.getByRole("button", { name: "AI로 정리" }).click();
  const card = page.getByRole("region", { name: "기록 확인" });
  await expect(card.getByRole("group", { name: "타자 임도윤" }).getByRole("button", { name: "1루", pressed: true })).toBeVisible();
  await card.getByRole("button", { name: "확정" }).click();
  await expect(situation.locator("title", { hasText: "1루 임도윤" })).toHaveCount(1);

  // 도루
  await input.fill("2루 도루 성공");
  await page.getByRole("button", { name: "AI로 정리" }).click();
  await expect(card).toContainText("도루");
  await card.getByRole("button", { name: "확정" }).click();
  await expect(situation.locator("title", { hasText: "2루 임도윤" })).toHaveCount(1);

  // 2루타 + 주자 홈인, 확인 카드에서 타자를 3루로 수정
  await input.fill("좌중간 2루타, 2루 주자 홈인");
  await page.getByRole("button", { name: "AI로 정리" }).click();
  await expect(card.getByRole("group", { name: "2루 주자 임도윤" }).getByRole("button", { name: "홈", pressed: true })).toBeVisible();
  await card.getByRole("group", { name: "타자 서지호" }).getByRole("button", { name: "3루" }).click();
  await expect(card.getByLabel("기록 후 상황")).toContainText("주자 3루");
  await expect(card.getByLabel("기록 후 상황")).toContainText("+1점");
  await page.screenshot({ path: testInfo.outputPath("confirm.png"), fullPage: true });
  await card.getByRole("button", { name: "확정" }).click();
  await expect(page.getByRole("region", { name: "스코어보드" })).toContainText("2");
  await expect(situation.locator("title", { hasText: "3루 서지호" })).toHaveCount(1);

  // 취소하면 직전 상태로
  await page.getByRole("button", { name: "취소" }).click();
  await expect(situation.locator("title", { hasText: "2루 임도윤" })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("모든 입력 칸에 placeholder가 있다", async ({ page }) => {
  for (const path of ["/", "/scout", "/record"]) {
    await page.goto(path);
    const missing = await page.locator("input:not([type=hidden]):not([placeholder]), textarea:not([placeholder])").count();
    expect(missing, path).toBe(0);
  }
});
