import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:3100";
const sharing =
  process.env.RIDELINK_LOCAL === "1" &&
  process.env.DATABASE_URL === process.env.RIDELINK_TEST_URL &&
  !!process.env.RIDELINK_TEST_URL?.endsWith("/ridelink_test");
export default defineConfig({
  ...(sharing ? { workers: 1 } : {}),
  testDir: "apps/web/tests",
  use: { baseURL },
  projects: [
    {
      name: "firefox",
      use: { browserName: "firefox", viewport: { width: 1280, height: 800 } },
    },
    {
      name: "mobile-webkit",
      use: {
        browserName: "webkit",
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    {
      name: "mobile",
      use: {
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: sharing
      ? "node apps/web/local/server.ts"
      : "pnpm --filter @ridelink/web exec next start -H 127.0.0.1 -p 3100",
    url: baseURL,
    timeout: 90000,
  },
});
