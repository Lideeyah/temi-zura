import { expect, test, type Page } from "@playwright/test";
import { formatMoney, nairaToKobo } from "../../src/lib/format";
import { seedState } from "../../src/lib/demo/seed";
import { deposit, planReserve, quote } from "../../src/lib/settlement";
import { REPLAY_DISCLOSURE } from "../../src/lib/sweep";

/** Fail the test on any console error or unhandled rejection. */
function watchConsole(page: Page) {
  const problems: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") problems.push(`console.error: ${msg.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  return () => expect(problems, problems.join("\n")).toEqual([]);
}

test("simulator figures equal settlement.ts output", async ({ page }) => {
  const clean = watchConsole(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Self-insurance for people who hate losing money." })).toBeVisible();

  await page.getByTestId("sim-preset-generator").click();
  await page.getByTestId("sim-horizon-slider").fill("12");
  let plan = planReserve(nairaToKobo(3_500_000), "movable", 12);
  await expect(page.getByTestId("sim-value")).toHaveText(formatMoney(nairaToKobo(3_500_000)));
  await expect(page.getByTestId("sim-target")).toHaveText(formatMoney(plan.target));
  await expect(page.getByTestId("sim-monthly")).toHaveText(formatMoney(plan.monthly));
  await expect(page.getByTestId("sim-monthly-tier1")).toHaveText(formatMoney(plan.monthlyTier1));
  await expect(page.getByTestId("sim-monthly-tier2")).toHaveText(formatMoney(plan.monthlyTier2));
  await expect(page.getByTestId("sim-horizon-tier1")).toHaveText(formatMoney(plan.monthlyTier1 * 12));

  await page.getByTestId("sim-value-slider").fill("825000");
  await page.getByTestId("sim-category-property").click();
  await page.getByTestId("sim-horizon-slider").fill("7");
  plan = planReserve(nairaToKobo(825_000), "property", 7);
  await expect(page.getByTestId("sim-target")).toHaveText(formatMoney(plan.target));
  await expect(page.getByTestId("sim-monthly")).toHaveText(formatMoney(plan.monthly));
  await expect(page.getByTestId("sim-monthly-tier1")).toHaveText(formatMoney(plan.monthlyTier1));
  await expect(page.getByTestId("sim-monthly-tier2")).toHaveText(formatMoney(plan.monthlyTier2));
  await expect(page.getByTestId("sim-withdraw-fee")).toHaveText("0.00%");
  await expect(page.getByTestId("sim-tier1-claim-fee")).toHaveText("₦0");
  clean();
});

test("vault: switch persona, withdraw Tier 1 at zero fee, ledger row", async ({ page }) => {
  const clean = watchConsole(page);
  await page.goto("/vault");
  await expect(page.getByTestId("merchant-name")).toHaveText("Mama Tunde");
  await expect(page.getByTestId("tier1-balance")).toHaveText("₦595,000");
  await expect(page.getByTestId("pool-balance")).toHaveText("₦48,200,000");

  await page.getByTestId("persona-chidi").click();
  await expect(page.getByTestId("merchant-name")).toHaveText("Chidi");
  await expect(page.getByTestId("tier1-balance")).toHaveText("₦340,000");
  await expect(page.getByTestId("tier2-balance")).toHaveText("₦60,000");
  await expect(page.getByTestId("lifetime-deposits")).toHaveText("₦400,000");

  await page.getByTestId("open-withdraw").click();
  await expect(page.getByRole("dialog", { name: "Take your Tier 1 out" })).toBeVisible();
  await page.getByTestId("withdraw-amount").fill("40,000");
  await expect(page.getByTestId("withdraw-fee")).toHaveText("₦0 · 0.00%");
  await page.getByTestId("withdraw-submit").click();
  await expect(page.getByTestId("withdraw-done")).toContainText("Fee ₦0");
  await expect(page.getByTestId("tier1-balance")).toHaveText("₦300,000");

  const row = page.getByTestId("ledger-row").first();
  await expect(row).toHaveAttribute("data-kind", "withdrawal");
  await expect(row).toContainText("₦40,000");
  await expect(row.getByTestId("ledger-fee")).toHaveText("₦0");

  // Full withdrawal is also free.
  await page.getByTestId("withdraw-max").click();
  await page.getByTestId("withdraw-submit").click();
  await expect(page.getByTestId("tier1-balance")).toHaveText("₦0");
  await expect(page.getByTestId("ledger-row").first().getByTestId("ledger-fee")).toHaveText("₦0");
  clean();
});

test("claim sheet: after a deposit, its Tier 1 matches the header and the quote is recomputed", async ({ page }) => {
  const clean = watchConsole(page);
  await page.goto("/vault");
  await expect(page.getByTestId("tier1-balance")).toHaveText("₦595,000");

  await page.getByTestId("open-deposit").click();
  await page.getByTestId("fund-tab-simulate").click();
  await page.getByTestId("simulate-deposit").click();
  await expect(page.getByTestId("last-credit")).toBeVisible();
  await page.keyboard.press("Escape");

  const seeded = seedState();
  const mama = seeded.merchants["mama-tunde"];
  const after = deposit(mama.book, seeded.pool, nairaToKobo(50_000));
  const header = formatMoney(after.merchant.tier1);
  await expect(page.getByTestId("tier1-balance")).toHaveText(header);

  await page.getByTestId("open-claim").click();
  await expect(page.getByTestId("claim-loss")).toHaveValue("900000");
  await expect(page.getByTestId("quote-tier1-balance")).toHaveText(header);
  expect(await page.getByTestId("quote-tier1-balance").textContent()).toBe(await page.getByTestId("tier1-balance").textContent());

  const expected = quote(mama.book.assets[0].assetId, nairaToKobo(900_000), { ...after.merchant, assets: mama.book.assets }, after.pool);
  await expect(page.getByTestId("quote-tier1-draw")).toHaveText(formatMoney(after.merchant.tier1));
  await expect(page.getByTestId("quote-tier2-draw")).toHaveText(formatMoney(expected.tier2Draw));
  await expect(page.getByTestId("quote-fee")).toHaveText(formatMoney(expected.settlementFee));
  clean();
});

test("registration: each track renders an asset hash", async ({ page }) => {
  const clean = watchConsole(page);
  await page.goto("/vault");
  await page.getByTestId("persona-chidi").click();
  await expect(page.getByTestId("merchant-name")).toHaveText("Chidi");
  await page.getByTestId("open-register").click();
  await expect(page.getByRole("dialog", { name: "Bind the thing your business runs on" })).toBeVisible();

  // Track A: a different generator's plate, read on device.
  await page.getByLabel("Sample plate").selectOption({ label: "A different generator" });
  await page.getByTestId("plate-read").click();
  await expect(page.getByTestId("plate-candidate").first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("machinery-asset-id")).toHaveText(/^0x[0-9a-f]{64}$/);
  await page.getByTestId("machinery-register").click();
  await expect(page.getByTestId("machinery-registered")).toContainText(/0x[0-9a-f]{64}/);

  // Track B: a GPS fix bound to a prepaid meter.
  await page.getByTestId("track-property").click();
  await page.getByTestId("locate-shop").click();
  await expect(page.getByTestId("fix-readout")).toContainText("8a589c99e00ffff");
  await expect(page.getByTestId("fix-readout")).toContainText("12,291 m²");
  await page.getByTestId("meter-number").fill("04512345678");
  await page.getByTestId("property-register").click();
  await expect(page.getByTestId("property-registered")).toContainText(/0x[0-9a-f]{64}/);
  clean();
});

test("sweep: evaluator mode refuses first, spoof refuses, valid replay settles", async ({ page }) => {
  const clean = watchConsole(page);
  await page.goto("/vault");
  await page.getByTestId("open-claim").click();
  await expect(page.getByRole("dialog", { name: "Prove the loss on your own hardware" })).toBeVisible();
  await expect(page.getByTestId("claim-loss")).toHaveValue("900000");

  // The real attempt runs first. No replay exists before it.
  await expect(page.getByTestId("sweep-replay")).toHaveCount(0);
  await page.getByTestId("sweep-run").click();
  await expect(page.getByTestId("gate-tremor")).toHaveAttribute("data-state", "fail", { timeout: 15_000 });
  await expect(page.getByTestId("gate-tremor")).toContainText(/TremorAttestationFailed\(\d+, 100\)/);
  await expect(page.getByTestId("gate-parallax")).toHaveAttribute("data-state", "fail");
  await expect(page.getByTestId("gate-parallax")).toContainText(/ParallaxAttestationFailed\(([0-7]\d\d|800|\d{1,2}), 850\)/);
  await expect(page.getByTestId("sweep-replay")).toBeVisible();

  // Spoof: a photograph is a flat plane.
  await page.getByTestId("sweep-spoof").click();
  await expect(page.getByTestId("gate-parallax")).toHaveAttribute("data-state", "fail", { timeout: 15_000 });
  await expect(page.getByTestId("gate-parallax")).toContainText("ParallaxAttestationFailed(455, 850)");
  await expect(page.getByTestId("claim-settle")).toBeDisabled();

  // Valid only on labelled substitutes: synthetic motion and bundled footage.
  await page.getByTestId("sweep-replay").click();
  await expect(page.getByTestId("gate-parallax")).toHaveAttribute("data-state", "pass", { timeout: 15_000 });
  await expect(page.getByTestId("gate-tremor")).toHaveAttribute("data-state", "pass");
  await expect(page.getByTestId("replay-disclosure")).toHaveText(REPLAY_DISCLOSURE);
  await expect(page.getByTestId("sweep-console")).toContainText(REPLAY_DISCLOSURE);
  await expect(page.getByTestId("sweep-console")).toContainText("replayed · camera footage");

  await page.getByTestId("identity-read").click();
  await expect(page.getByTestId("gate-identity")).toHaveAttribute("data-state", "pass", { timeout: 60_000 });

  const seeded = seedState();
  const mama = seeded.merchants["mama-tunde"];
  const expected = quote(mama.book.assets[0].assetId, nairaToKobo(900_000), mama.book, seeded.pool);

  await page.getByTestId("claim-settle").click();
  await expect(page.getByTestId("receipt")).toBeVisible();
  await expect(page.getByTestId("receipt-instant")).toBeVisible();
  await expect(page.getByTestId("receipt-tier1-draw")).toHaveText(formatMoney(expected.tier1Draw));
  await expect(page.getByTestId("receipt-tier2-draw")).toHaveText(formatMoney(expected.tier2Draw));
  await expect(page.getByTestId("receipt-payout")).toHaveText(formatMoney(expected.payout));
  await expect(page.getByTestId("receipt-fee")).toHaveText(formatMoney(expected.settlementFee));
  await expect(page.getByTestId("receipt-credited")).toHaveText(formatMoney(expected.tier2Draw - expected.settlementFee));
  await expect(page.getByTestId("receipt-tier1-after")).toHaveText(
    formatMoney(mama.book.tier1 + expected.tier2Draw - expected.settlementFee),
  );
  await expect(page.getByTestId("receipt-disclosure")).toHaveText(REPLAY_DISCLOSURE);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByTestId("tier1-balance")).toHaveText(formatMoney(mama.book.tier1 + expected.tier2Draw - expected.settlementFee));
  clean();
});
