import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "off",
  },
  webServer: {
    command: "npm run preview -- --port 4173",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  projects: [
    { name: "mobile", testIgnore: /touch\.spec/, use: { viewport: { width: 390, height: 844 } } },
    { name: "tablet", testIgnore: /touch\.spec/, use: { viewport: { width: 768, height: 1024 } } },
    { name: "desktop", testIgnore: /touch\.spec/, use: { viewport: { width: 1440, height: 900 } } },
    {
      name: "android-390",
      testMatch: /touch\.spec|fluidity\.spec|film\.spec/,
      use: {
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        userAgent:
          "Mozilla/5.0 (Linux; Android 15; A024) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      },
    },
    {
      name: "android",
      testMatch: /touch\.spec|fluidity\.spec|film\.spec/,
      use: {
        viewport: { width: 412, height: 915 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        userAgent:
          "Mozilla/5.0 (Linux; Android 15; A024) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      },
    },
    {
      name: "phone-360",
      testMatch: /site\.spec|fluidity\.spec|film\.spec/,
      use: { viewport: { width: 360, height: 780 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
    },
    {
      name: "phone-landscape",
      testMatch: /site\.spec|fluidity\.spec|film\.spec/,
      use: {
        viewport: { width: 844, height: 390 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
