import { expect, test, type Page } from "@playwright/test";

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

// 심사 제출용 핵심 플로우 3단계. 로컬은 fixtures + AI 미호출 모드.
test("STEP 1: 체험하기 → 추천 받기 → 해석된 조건·추천 목록 → 이 조건 저장", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/");
  await page.getByRole("link", { name: "예시 데이터로 체험하기" }).click();
  await expect(page).toHaveURL(/\/search/);
  await expect(page.getByPlaceholder(/고교 2학년 이하 우완/)).toHaveValue(/제구력과 탈삼진/);

  await page.getByRole("button", { name: "추천 받기" }).click();
  const parsed = page.getByRole("region", { name: "AI가 해석한 조건" });
  await expect(parsed).toContainText("고교 2학년 이하 · 우완 · 10이닝 이상 투구");
  await expect(parsed).toContainText("제구력 40%");

  const list = page.getByRole("region", { name: "추천 목록" });
  await expect(list).toContainText("표본 부족으로 제외");
  const first = list.getByRole("article").first();
  await expect(first).toContainText("테스트투수01");
  await expect(first).toContainText("30.1");
  await expect(first).toContainText("미측정");
  await expect(first).toContainText("공식 기록");
  await expect(first).toContainText("[테스트 모드]");

  // 조건 수정: 좌완으로 바꾸면 다시 계산
  await parsed.getByRole("button", { name: "조건 수정" }).click();
  await parsed.getByRole("button", { name: "좌완" }).click();
  await parsed.getByRole("button", { name: "수정한 조건으로 다시 계산" }).click();
  await expect(list.getByRole("article").first()).toContainText("테스트투수03");
  await parsed.getByRole("button", { name: "조건 수정" }).click();
  await parsed.getByRole("button", { name: "우완" }).click();
  await parsed.getByRole("button", { name: "수정한 조건으로 다시 계산" }).click();
  await expect(list.getByRole("article").first()).toContainText("테스트투수01");

  await page.getByRole("button", { name: "이 조건 저장" }).click();
  await expect(page.getByRole("button", { name: "✔ 저장됨" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("step1.png"), fullPage: true });
  expect(errors).toEqual([]);
});

async function step1(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "예시 데이터로 체험하기" }).click();
  await page.getByRole("button", { name: "추천 받기" }).click();
  await page.getByRole("button", { name: "이 조건 저장" }).click();
  await page.getByRole("link", { name: /다음: 경기 영상 분석/ }).click();
  await expect(page).toHaveURL(/\/analyze/);
}

test("STEP 2: 데모 영상 분석 → 구간 재생 → 선수 프로필 저장 → 자동 재평가", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await step1(page);
  await expect(page.getByRole("button", { name: /테스트 영상/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "분석 실행" }).click();
  const result = page.getByRole("region", { name: "영상 분석 결과" });
  await expect(result).toContainText("투구 장면 구간 (2개)");
  await expect(result).toContainText("중심 이동·착지");
  await expect(result).toContainText("분석 한계");
  await expect(page.getByRole("status").filter({ hasText: "프로필에 저장" })).toContainText("저장된 조건 1/1개를 자동 재평가");

  await result.getByRole("button", { name: /0:03\.0–0:05\.0/ }).click();
  await expect(page.getByText("재생 중: 테스트투수07 투구 #2")).toBeVisible();
  await expect(page.locator("video")).toHaveAttribute("src", "/api/fixture-video");
  await page.screenshot({ path: testInfo.outputPath("step2.png"), fullPage: true });
  expect(errors).toEqual([]);
});
