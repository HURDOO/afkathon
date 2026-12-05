import { createHash } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const demoURL = process.env.SCOUTLINE_E2E_BASE_URL ?? "http://127.0.0.1:4201";
const disallowed = "select, input[type=file], a[target=_blank], [contenteditable]:not([contenteditable=false]), canvas";
const missingPlaceholder = "input:not([type=hidden]):not([placeholder]), textarea:not([placeholder])";

async function expectRobotCompatible(page: Page) {
  const unsupported = await page.locator(disallowed).evaluateAll((elements) => elements.map((element) => element.outerHTML));
  expect(unsupported, "unsupported controls in review flow").toEqual([]);
  await expect(page.locator(missingPlaceholder)).toHaveCount(0);
}

test("Scoutline 공개 시연에서 3명 추천부터 영상 검수와 메일 수신까지 완료한다", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));

  await test.step("예시 검색 결과 3명과 수요를 저장한다", async () => {
    await page.goto(demoURL);
    await page.getByRole("link", { name: /예시 데이터로 체험하기/ }).click();
    await page.locator("#query-form button[type=submit]").click();
    await expect(page.locator(".result-count")).toHaveText("3명");
    await expect(page.locator(".data-table tbody tr")).toHaveCount(3);
    await expectRobotCompatible(page);
    await page.locator('#criteria-form button[name="intent"][value="save"]').click();
    await expect(page).toHaveURL(/#dashboard$/);
  });

  await test.step("투구 근거를 재생하고 검수 구간을 수정한다", async () => {
    await page.getByRole("navigation").getByRole("link", { name: "영상 분석" }).click();
    await page.locator("button[data-demo-analysis]").click();
    const clip = page.locator(".clip-list button").first();
    await expect(clip).toBeVisible({ timeout: 60_000 });
    await clip.click();
    await expect.poll(() => page.locator("#evidence-video").evaluate(
      (video: HTMLVideoElement) => video.currentTime,
    )).toBeGreaterThan(2);
    await page.locator("button[data-review-toggle]").click();
    await page.getByPlaceholder("시작 초").fill("2.70");
    await page.getByPlaceholder("종료 초").fill("4.15");
    await expectRobotCompatible(page);
    await page.locator("#video-review-form button[type=submit]").click();
    await expect(page.getByText("검수 완료", { exact: true })).toBeVisible();
  });

  await test.step("검수 리포트 3명과 시험 SMTP 수신 본문을 확인한다", async () => {
    await page.getByRole("navigation").getByRole("link", { name: "추천 메일" }).click();
    const latest = page.locator(".report-list li").first();
    await expect(latest).toContainText("영상 검수 후 추천 갱신");
    await expect(latest).toContainText("3명");
    await expect(latest).toContainText("테스트 SMTP 수신 완료", { timeout: 15_000 });
    await expect(page.locator(".report-body")).toContainText("#t=2.7,4.15");
    await expect(page.locator("[data-test-receipt]")).toContainText("테스트 수신함 본문 일치");
    const response = await page.request.get(new URL("/api/state", demoURL).href);
    expect(response.ok()).toBe(true);
    const { reports } = await response.json();
    const report = reports[0];
    expect(report.playerCount).toBe(3);
    expect(report.testReceipt).toBe(createHash("sha256").update(report.body).digest("hex"));
    await expectRobotCompatible(page);
  });

  const layout = await page.evaluate(() => ({ width: innerWidth, pageWidth: document.documentElement.scrollWidth }));
  expect(layout.pageWidth).toBeLessThanOrEqual(layout.width);
  await page.screenshot({ path: testInfo.outputPath("scoutline-review.png") });
  expect(errors).toEqual([]);
});
