import { expect, test } from "@playwright/test";
import { formatMoney, nairaToKobo } from "../../src/lib/format";
import { seedState } from "../../src/lib/demo/seed";
import { quote } from "../../src/lib/settlement";
import { REPLAY_DISCLOSURE } from "../../src/lib/sweep";
import { STATIC_CAMERA_PATH } from "./paths";

/*
 * The judge's path: a laptop on a desk. The webcam is live but nothing in front
 * of it moves, and there is no accelerometer or gyroscope. The real sweep must
 * run first and be refused with its measured scores shown; only then may the
 * labelled replay be offered, and it must complete.
 */
test.use({
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-video-capture=${STATIC_CAMERA_PATH}`,
    ],
  },
});

test("evaluator path completes on a stationary laptop with a live camera", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") problems.push(`console.error: ${msg.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));

  await page.goto("/vault");
  await page.getByTestId("open-claim").click();
  await expect(page.getByRole("dialog", { name: "Prove the loss on your own hardware" })).toBeVisible();

  // Nothing is offered before the real hardware has been tried.
  await expect(page.getByTestId("sweep-replay")).toHaveCount(0);
  await expect(page.getByTestId("evaluator-banner")).toHaveCount(0);

  // The real sweep, against the live static camera and absent motion sensors.
  await page.getByTestId("sweep-run").click();
  await expect(page.getByTestId("gate-tremor")).toHaveAttribute("data-state", "fail", { timeout: 15_000 });
  await expect(page.getByTestId("gate-tremor")).toContainText("TremorAttestationFailed(0, 100)");
  await expect(page.getByTestId("gate-parallax")).toHaveAttribute("data-state", "fail");
  const parallaxText = await page.getByTestId("gate-parallax").textContent();
  const measured = Number(/ParallaxAttestationFailed\((\d+), 850\)/.exec(parallaxText ?? "")?.[1]);
  // A camera that never moves has no pan and no depth spread, and there is no gyroscope.
  expect(measured).toBeLessThan(100);
  await expect(page.getByTestId("sweep-console")).toContainText("measured · camera live · motion events 0");

  // The refusal and its measured scores are shown before the substitute is offered.
  await expect(page.getByTestId("evaluator-measured")).toHaveText(
    `TremorAttestationFailed(0, 100) · ParallaxAttestationFailed(${measured}, 850)`,
  );
  await expect(page.getByTestId("sweep-replay")).toBeVisible();

  // The labelled replay: both substitutes, and it reaches a pass.
  await page.getByTestId("sweep-replay").click();
  await expect(page.getByTestId("footage-player")).toBeVisible();
  await expect(page.getByText("Bundled sample footage · not this camera")).toBeVisible();
  await expect(page.getByTestId("gate-tremor")).toHaveAttribute("data-state", "pass", { timeout: 15_000 });
  await expect(page.getByTestId("gate-parallax")).toHaveAttribute("data-state", "pass");

  const disclosure = page.getByTestId("replay-disclosure");
  await expect(disclosure).toHaveText(REPLAY_DISCLOSURE);
  await expect(disclosure).toContainText("synthetic handheld trace replaced this device's motion sensors");
  await expect(disclosure).toContainText("bundled sample footage replaced its camera frames");
  await expect(disclosure).toContainText("a real claim from it is refused");
  await expect(page.getByTestId("sweep-console")).toContainText("replayed · camera footage");
  // The refused real attempt stays on the record.
  await expect(page.getByTestId("sweep-console")).toContainText(`ParallaxAttestationFailed(${measured}, 850)`);

  // Gate 3 still has to match.
  await page.getByTestId("identity-read").click();
  await expect(page.getByTestId("gate-identity")).toHaveAttribute("data-state", "pass", { timeout: 60_000 });

  const seeded = seedState();
  const mama = seeded.merchants["mama-tunde"];
  const expected = quote(mama.book.assets[0].assetId, nairaToKobo(900_000), mama.book, seeded.pool);
  await page.getByTestId("claim-settle").click();
  await expect(page.getByTestId("receipt")).toBeVisible();
  await expect(page.getByTestId("receipt-credited")).toHaveText(formatMoney(expected.tier2Draw - expected.settlementFee));
  await expect(page.getByTestId("receipt-disclosure")).toHaveText(REPLAY_DISCLOSURE);

  expect(problems, problems.join("\n")).toEqual([]);
});
