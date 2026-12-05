import { defineConfig, devices } from "@playwright/test";

// 심사 로봇 흉내: 데스크톱 브라우저로 핵심 플로우 + 모바일 스크린샷 1장 (루브릭 A1·A2).
const port = process.env.E2E_PORT ?? "3100"; // 같은 머신에서 여러 작업 폴더가 동시에 테스트할 때 바꾼다
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 180_000, // 로봇 제한: 로그인 포함 전체 3분
  use: { baseURL },
  testIgnore: process.env.E2E_BASE_URL ? ["**/record-parse.spec.ts", "**/game-sim.spec.ts", "**/gemini-cooldown.spec.ts"] : [],
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: `pnpm build && pnpm start -p ${port}`, url: baseURL, reuseExistingServer: !process.env.CI, timeout: 180_000, env: { AI_DISABLED: "1" } }, // 실제 AI 호출 없이 규칙 파서로 테스트
});
