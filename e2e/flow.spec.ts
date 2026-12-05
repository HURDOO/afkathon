import { expect, test, type Page } from "@playwright/test";

// 로컬은 fixtures + AI 미호출 모드라 결과 문구가 고정된다. 배포·터널 주소(E2E_BASE_URL)는 실제 AI라
// 가중치·사유·순위가 달라질 수 있어 구조만 확인한다.
const local = !process.env.E2E_BASE_URL;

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

  // 로딩 중에는 경과 시간과 최대 대기 시간을 보여 준다
  await page.route("**/api/scout/criteria", async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.getByRole("button", { name: "추천 받기" }).click();
  await expect(page.getByRole("status").filter({ hasText: "해석하는 중" })).toContainText("최대 20초");
  const parsed = page.getByRole("region", { name: "AI가 해석한 조건" });
  await expect(parsed).toContainText("고교 2학년 이하 · 우완 · 10이닝 이상 투구");
  if (local) await expect(parsed).toContainText("제구력 40%");

  const list = page.getByRole("region", { name: "추천 목록" });
  await expect(list).toContainText("표본 부족으로 제외");
  const first = list.getByRole("article").first();
  await expect(first).toContainText("미측정");
  await expect(first).toContainText("출처:");
  await expect(first).toContainText("이닝 표본");
  if (local) {
    await expect(first).toContainText("테스트투수01");
    await expect(first).toContainText("30.1");
    await expect(first).toContainText("[테스트 모드]");
  }

  // 조건 수정: 좌완으로 바꾸면 다시 계산
  await parsed.getByRole("button", { name: "조건 수정" }).click();
  await parsed.getByRole("button", { name: "좌완" }).click();
  await parsed.getByRole("button", { name: "수정한 조건으로 다시 계산" }).click();
  await expect(list.getByRole("article").first()).toContainText("테스트투수03");
  await parsed.getByRole("button", { name: "조건 수정" }).click();
  await parsed.getByRole("button", { name: "우완" }).click();
  await parsed.getByRole("button", { name: "수정한 조건으로 다시 계산" }).click();
  if (local) await expect(list.getByRole("article").first()).toContainText("테스트투수01");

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
  await expect(page.locator("video")).toHaveAttribute("src", "/api/local-video/fixture-clip.mp4");
  await page.screenshot({ path: testInfo.outputPath("step2.png"), fullPage: true });
  expect(errors).toEqual([]);
});

test("STEP 3: 재추천 결과 보기 → 바뀐 부분 강조 → 메일 발송 → 발송 기록·중복 방지", async ({ page }, testInfo) => {
  const errors = trackErrors(page);
  await step1(page);
  await page.getByRole("button", { name: "분석 실행" }).click();
  await page.getByRole("link", { name: /재추천 결과 보기/ }).click();
  await expect(page).toHaveURL(/\/mailing/);

  const changes = page.getByRole("group", { name: "바뀐 부분" });
  await expect(changes).toContainText("테스트투수07");
  await expect(changes).toContainText("추천 사유 갱신");
  if (local) {
    await expect(changes).toContainText("2위 → 1위");
    const top = page.getByRole("region", { name: "재추천 결과" }).getByRole("article").first();
    await expect(top).toContainText("테스트투수07");
    await expect(top).toContainText("▲ 1계단");
    await expect(top.getByRole("button", { name: /▶/ }).first()).toBeVisible(); // 근거 영상 구간
  }

  await expect(page.getByPlaceholder(/받는 사람 이메일/)).toHaveValue(local ? "scout@example.com" : /@/);
  await page.getByRole("button", { name: "추천 리포트 메일 보내기" }).click();
  // 로컬은 테스트 모드, 배포는 실제 발송 결과(발송됨·실패·중복)가 상태로 나온다
  await expect(page.getByRole("status").filter({ hasText: local ? "테스트 모드" : /발송|실패|보내지 않았/ })).toBeVisible();
  const log = page.getByRole("list", { name: "발송 기록" });
  await expect(log).toContainText("scout@example.com");
  await expect(log).toContainText("테스트투수07");
  await page.screenshot({ path: testInfo.outputPath("step3.png"), fullPage: true });
  expect(errors).toEqual([]);
});

test("메일 API: 이미 보낸 추천 결과는 다시 보내지 않는다", async ({ request }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop" || !!process.env.E2E_BASE_URL);
  const body = {
    to: "scout@example.com",
    reports: [{ conditionText: "조건", items: [{ rank: 1, name: "테스트투수01", school: "테스트고", grade: 2, throws: "R", innings: "30.1", stats: "", score: 80, coverage: 80, reason: "사유", change: "", unmeasured: [], sourceUrl: "https://example.com", profilePath: "/players/x" }] }],
  };
  const first = await (await request.post("/api/scout/mail", { data: body })).json();
  expect(first.status).toBe("test_mode");
  const again = await (await request.post("/api/scout/mail", { data: { ...body, sentDigests: [first.digest] } })).json();
  expect(again.status).toBe("skipped_duplicate");
  expect(again.digest).toBe(first.digest);
  const bad = await request.post("/api/scout/mail", { data: { ...body, to: "not-an-email" } });
  expect(bad.status()).toBe(400);
});

test("나머지 화면: 대시보드·선수 상세·관심 선수", async ({ page }) => {
  const errors = trackErrors(page);
  await step1(page);
  await page.getByRole("button", { name: "분석 실행" }).click();
  await expect(page.getByRole("link", { name: /재추천 결과 보기/ })).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("region", { name: "추천 선수" })).toContainText("테스트투수07");
  await expect(page.getByRole("region", { name: "최근 영상 분석" })).toContainText("테스트투수07");
  await page.getByRole("region", { name: "추천 선수" }).getByRole("link", { name: "테스트투수07" }).click();

  await expect(page.getByRole("heading", { name: "테스트투수07" })).toBeVisible();
  await expect(page.getByRole("region", { name: "공식 기록" })).toContainText("26.2");
  await expect(page.getByRole("region", { name: "추천 사유" })).toContainText("1위");
  await expect(page.getByRole("region", { name: "영상 분석" })).toContainText("장면 간 일관성");
  await page.getByRole("button", { name: "☆ 관심 선수에 추가" }).click();

  await page.getByRole("link", { name: "관심 선수" }).click();
  await expect(page.getByRole("table", { name: "관심 선수 비교" })).toContainText("테스트투수07");
  expect(errors).toEqual([]);
});
