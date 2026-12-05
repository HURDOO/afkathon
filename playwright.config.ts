import { defineConfig, devices } from "@playwright/test";

// 심사 로봇 흉내: 데스크톱 브라우저로 핵심 플로우 + 모바일 폭(390px) 확인 (루브릭 A1·A2).
// 로컬·CI는 fixtures/(테스트투수01…)와 AI 미호출 모드로 돌린다. 배포 URL 점검은 E2E_BASE_URL로.
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3100";
const UNIT = ["**/csv.spec.ts", "**/metrics.spec.ts", "**/recommend.spec.ts", "**/gemini-cooldown.spec.ts"];

export default defineConfig({
  testDir: "./e2e",
  timeout: 180_000, // 로봇 제한: 전체 3분
  use: { baseURL },
  testIgnore: process.env.E2E_BASE_URL ? UNIT : [],
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } }, testIgnore: UNIT },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "pnpm build && pnpm start -p 3100",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        env: { AI_DISABLED: "1", SCOUT_FIXTURES: "1", MAIL_TO_DEFAULT: "scout@example.com" },
      },
});
