import { expect, test, type Page } from "@playwright/test";

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

// 유튜브 iframe은 테스트에서 빈 페이지로 대신한다 (네트워크·광고와 무관하게 결정적으로)
async function stubYouTube(page: Page) {
  await page.route("https://www.youtube-nocookie.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><title>youtube</title>" }),
  );
}

// 심사 제출용 핵심 플로우 3단계 (docs/RUBRIC.md와 같게 유지)
test("핵심 플로우: 체험하기 → 위기 상황 프리셋 → 장면 재생", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await stubYouTube(page);
  await page.goto("/");

  // 1. 첫 화면에서 '예시 데이터로 체험하기'
  await page.getByRole("link", { name: "예시 데이터로 체험하기" }).click();
  await expect(page).toHaveURL(/\/scout/);

  // 2. '위기 상황의 삼진·볼넷' 선택 (2026 봉황대기 16강 충암고–강릉고 실제 기록)
  await page.getByRole("button", { name: /위기 상황의 삼진·볼넷/ }).click();
  const kimJiyul = page.getByRole("region", { name: "김지율" });
  const kimMinchan = page.getByRole("region", { name: "김민찬" });
  await expect(kimJiyul).toContainText("평균자책점 1.57");
  await expect(kimJiyul).toContainText("조건에 맞는 타석 4개 중 영상 연결 4개");
  await expect(kimMinchan).toContainText("조건에 맞는 타석 2개 중 영상 연결 2개");

  // 3. 김지율의 첫 장면 보기 → KBSA 중계 영상이 5회초 원지우 타석부터
  await kimJiyul.getByRole("button", { name: /장면 보기/ }).first().click();
  await expect(page.getByText("재생 중: 김지율")).toBeVisible();
  await expect(page.getByText("공식 중계 영상 · KBSA 공식 중계").first()).toBeVisible();
  await expect(page.locator("iframe")).toHaveAttribute("src", /youtube-nocookie\.com\/embed\/3zeYW8qrc0g\?start=4075&/);

  await page.screenshot({ path: testInfo.outputPath("scout.png"), fullPage: true });
  expect(errors).toEqual([]);
});

test("경기 기록: 투구 버튼으로 볼카운트가 쌓이고 볼넷이 스카우트 화면에 붙는다", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await stubYouTube(page);
  await page.goto("/record");

  const situation = page.getByRole("region", { name: "현재 상황" });
  const panel = page.getByRole("region", { name: "기록 입력" });
  await expect(situation).toContainText("9회말");
  await expect(panel.getByRole("heading")).toContainText("5번 오유찬 타석 0-0");
  await expect(page.getByRole("region", { name: "스코어보드" })).toContainText("충암고");
  await page.screenshot({ path: testInfo.outputPath("record.png"), fullPage: true });

  const ball = panel.getByRole("button", { name: "볼", exact: true });
  await ball.click();
  await expect(page.getByRole("status")).toContainText("볼 기록됨 · 지금 9회말 1아웃 1-0");
  await ball.click();
  await ball.click();

  // 실제 중계에서 오유찬 타석이 시작되는 시점을 넣고 네 번째 볼
  await panel.getByPlaceholder("영상 시점 (예: 2:32:25)").fill("2:32:25");
  await ball.click();
  await expect(page.getByRole("status")).toContainText("→ 5번 오유찬 볼넷");
  await expect(panel.getByRole("heading")).toContainText("6번 김윤 타석 0-0");

  await page.getByRole("link", { name: /스카우트 화면에서 이 장면 보기/ }).click();
  await expect(page).toHaveURL(/\/scout\?new=/);
  await expect(page.getByRole("region", { name: "김민찬" }).getByText("방금 기록")).toBeVisible();
  expect(errors).toEqual([]);
});

test("경기 기록: 말로 기록하고 확인 카드에서 주자 이동을 고쳐 확정", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await page.goto("/record");
  const input = page.getByPlaceholder("예: 좌중간 2루타, 1루 주자 홈인");
  const situation = page.getByRole("region", { name: "현재 상황" });
  await expect(situation.locator("title", { hasText: "1루 신지호" })).toHaveCount(1);
  await expect(situation.locator("title", { hasText: "2루 배정호" })).toHaveCount(1);

  // 우전 안타: 기본은 한 베이스씩 진루, 확인 카드에서 2루 주자를 홈으로 고친다
  await input.fill("우전 안타");
  await page.getByRole("button", { name: "AI로 정리" }).click();
  const card = page.getByRole("region", { name: "기록 확인" });
  await expect(card.getByRole("group", { name: "타자 오유찬" }).getByRole("button", { name: "1루", pressed: true })).toBeVisible();
  await expect(card.getByRole("group", { name: "2루 주자 배정호" }).getByRole("button", { name: "3루", pressed: true })).toBeVisible();
  await card.getByRole("group", { name: "2루 주자 배정호" }).getByRole("button", { name: "홈" }).click();
  await expect(card.getByLabel("기록 후 상황")).toContainText("+1점");
  await page.screenshot({ path: testInfo.outputPath("confirm.png"), fullPage: true });
  await card.getByRole("button", { name: "확정" }).click();
  await expect(situation.locator("title", { hasText: "1루 오유찬" })).toHaveCount(1);
  await expect(situation.locator("title", { hasText: "2루 신지호" })).toHaveCount(1);
  await expect(page.getByRole("region", { name: "스코어보드" })).toContainText("2");

  // 취소하면 직전 상태로
  await page.getByRole("button", { name: "취소" }).click();
  await expect(situation.locator("title", { hasText: "1루 신지호" })).toHaveCount(1);
  await expect(situation.locator("title", { hasText: "2루 배정호" })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("모든 입력 칸에 placeholder가 있다", async ({ page }) => {
  for (const path of ["/", "/scout", "/record"]) {
    await page.goto(path);
    const missing = await page.locator("input:not([type=hidden]):not([placeholder]), textarea:not([placeholder])").count();
    expect(missing, path).toBe(0);
  }
});
