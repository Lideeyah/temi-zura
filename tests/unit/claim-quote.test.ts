import { describe, expect, it } from "vitest";
import { nairaToKobo as n } from "@/lib/format";
import { suggestedClaimLoss } from "@/lib/demo/claim-default";
import { seedState } from "@/lib/demo/seed";
import { applyBps, deposit, quote } from "@/lib/settlement";
import { PROTOCOL_SETTLEMENT_FEE_BPS } from "@/lib/constants";

/**
 * Regression: after a deposit, the claim sheet's default claim must stay the
 * same ₦900,000, and every quote term must come from the post-deposit book.
 */
describe("claim quote after a deposit", () => {
  const seeded = seedState();
  const mama = seeded.merchants["mama-tunde"];
  const asset = mama.book.assets[0];
  const after = deposit(mama.book, seeded.pool, n(40_000));

  it("the deposit lands as the header shows it", () => {
    expect(after.merchant.tier1).toBe(n(629_000));
    expect(after.merchant.tier2Contributed).toBe(n(111_000));
    expect(after.merchant.lifetimeDeposits).toBe(n(740_000));
  });

  it("the default claim does not move with the balance", () => {
    // Depends on the asset alone, so the same before and after the deposit.
    expect(suggestedClaimLoss(asset)).toBe(n(900_000));
  });

  it("the quote draws the post-deposit Tier 1 and charges 1.50% of the recomputed mutual draw", () => {
    const loss = suggestedClaimLoss(asset);
    const q = quote(asset.assetId, loss, { ...after.merchant, assets: mama.book.assets }, after.pool);
    expect(q.tier1Draw).toBe(after.merchant.tier1);
    expect(q.tier1Draw).toBe(n(629_000));
    expect(q.tier2Draw).toBe(n(271_000));
    expect(q.settlementFee).toBe(applyBps(q.tier2Draw, PROTOCOL_SETTLEMENT_FEE_BPS));
    expect(q.settlementFee).toBe(n(4_065));
    expect(q.tier2Draw - q.settlementFee).toBe(n(266_935));
  });
});
