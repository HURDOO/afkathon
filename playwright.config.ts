import { defineConfig, devices } from "@playwright/test";

// 심사 로봇 흉내: 데스크톱 브라우저로 핵심 플로우 + 모바일 스크린샷 1장 (루브릭 A1·A2).
const localNextURL = "http://127.0.0.1:4200";
const baseURL = process.env.E2E_BASE_URL ?? localNextURL;

export default defineConfig({
  testDir: "./e2e",
  timeout: 180_000, // 로봇 제한: 로그인 포함 전체 3분
  use: { baseURL },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    ...(process.env.E2E_BASE_URL
      ? []
      : [{
          command: "pnpm build && pnpm start --hostname 127.0.0.1 --port 4200",
          url: localNextURL,
          reuseExistingServer: false,
          timeout: 180_000,
        }]),
  ],
});
