import { defineConfig, devices } from "@playwright/test";
import { FAKE_CAMERA_PATH } from "./tests/e2e/paths";

const PORT = 3418;

const chromium = {
  ...devices["Desktop Chrome"],
  permissions: ["camera", "geolocation"],
  // Balogun Market, with a fix well inside the ±100 m limit.
  geolocation: { latitude: 6.4541, longitude: 3.3947, accuracy: 24 },
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-video-capture=${FAKE_CAMERA_PATH}`,
    ],
  },
};

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "mobile-390", use: { ...chromium, viewport: { width: 390, height: 844 }, isMobile: false, hasTouch: true } },
    { name: "desktop-1440", use: { ...chromium, viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 300_000,
    reuseExistingServer: false,
  },
});
