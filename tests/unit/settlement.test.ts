import { describe, expect, it } from "vitest";
import {
  INSTANT_TIER2_CAP_BPS,
  LIFETIME_DEPOSIT_MULTIPLE,
  PROTOCOL_SETTLEMENT_FEE_BPS,
  SEED_POOL_KOBO,
  TIER1_SPLIT_BPS,
  TIER2_DRAW_CAP_BPS,
} from "@/lib/constants";
import { nairaToKobo as n } from "@/lib/format";
import {
  applyBps,
  deposit,
  planReserve,
  quote,
  settle,
  settlementFee,
  splitDeposit,
  withdrawTier1,
  type MerchantBook,
  type PoolBook,
} from "@/lib/settlement";

const SEWING = "0xsewing";

function merchant(over: Partial<MerchantBook> = {}): MerchantBook {
  return {
    tier1: n(595_000),
    tier2Contributed: n(105_000),
    lifetimeDeposits: n(700_000),
    lifetimeTier2Drawn: 0,
    assets: [{ assetId: SEWING, track: "machinery", label: "Industrial sewing machine", declaredValue: n(1_200_000) }],
    ...over,
  };
}

const pool = (balance = SEED_POOL_KOBO): PoolBook => ({ balance, feesCollected: 0 });

describe("the 85/15 split", () => {
  it.each([
    [100_000, 85_000, 15_000],
    [700_000, 595_000, 105_000],
    [3_500_000, 2_975_000, 525_000],
  ])("splits ₦%i exactly into ₦%i and ₦%i", (amount, t1, t2) => {
    const split = splitDeposit(n(amount));
    expect(split.tier1).toBe(n(t1));
    expect(split.tier2).toBe(n(t2));
    expect(split.tier1 + split.tier2).toBe(n(amount));
  });

  it("never drifts a kobo, even on awkward amounts", () => {
    for (const amount of [1, 7, 99, 101, 12_345, 999_999, 3_333_333_33]) {
      const split = splitDeposit(amount);
      expect(split.tier1 + split.tier2).toBe(amount);
      expect(split.tier1).toBe(Math.floor((amount * TIER1_SPLIT_BPS) / 10_000));
    }
  });

  it("deposits move Tier 2 into the pool and count toward lifetime deposits", () => {
    const result = deposit(merchant(), pool(), n(100_000));
    expect(result.merchant.tier1).toBe(n(680_000));
    expect(result.merchant.tier2Contributed).toBe(n(120_000));
    expect(result.merchant.lifetimeDeposits).toBe(n(800_000));
    expect(result.pool.balance).toBe(SEED_POOL_KOBO + n(15_000));
  });
});

describe("Tier 1 withdrawal", () => {
  it("costs exactly 0 on a partial withdrawal", () => {
    const result = withdrawTier1(merchant(), n(10_000));
    expect(result.fee).toBe(0);
    expect(result.merchant.tier1).toBe(n(585_000));
  });

  it("costs exactly 0 on repeated withdrawals", () => {
    let m = merchant();
    let fees = 0;
    for (let i = 0; i < 50; i++) {
      const result = withdrawTier1(m, n(11_900));
      fees += result.fee;
      m = result.merchant;
    }
    expect(fees).toBe(0);
    expect(m.tier1).toBe(0);
  });

  it("costs exactly 0 on a full withdrawal, and on odd kobo amounts", () => {
    expect(withdrawTier1(merchant(), n(595_000)).fee).toBe(0);
    expect(withdrawTier1(merchant(), 1).fee).toBe(0);
    expect(withdrawTier1(merchant({ tier1: 3_333_333_33 }), 3_333_333_33).fee).toBe(0);
  });

  it("refuses to overdraw or withdraw nothing", () => {
    expect(() => withdrawTier1(merchant(), n(595_001))).toThrow("InvalidWithdrawalAmount");
    expect(() => withdrawTier1(merchant(), 0)).toThrow("InvalidWithdrawalAmount");
  });
});

describe("settlement fee", () => {
  it("is exactly 1.50% of the Tier 2 draw", () => {
    expect(PROTOCOL_SETTLEMENT_FEE_BPS).toBe(150);
    expect(settlementFee(n(305_000))).toBe(n(4_575));
    expect(settlementFee(n(100_000))).toBe(n(1_500));
    expect(settlementFee(n(1_000_000))).toBe(n(15_000));
  });

  it("is exactly 0 when the Tier 2 draw is 0", () => {
    expect(settlementFee(0)).toBe(0);
    const q = quote(SEWING, n(400_000), merchant(), pool());
    expect(q.tier2Draw).toBe(0);
    expect(q.settlementFee).toBe(0);
    expect(q.netPayout).toBe(n(400_000));
  });

  it("is charged on the Tier 2 draw only, never on the Tier 1 portion", () => {
    const q = quote(SEWING, n(900_000), merchant(), pool());
    expect(q.tier1Draw).toBe(n(595_000));
    expect(q.tier2Draw).toBe(n(305_000));
    expect(q.settlementFee).toBe(applyBps(q.tier2Draw, 150));
  });
});

describe("the solvency invariant", () => {
  function expectInvariant(q: ReturnType<typeof quote>) {
    const { remainingLoss, poolCap, lifetimeHeadroom, pool: p } = q.terms;
    expect(q.payout).toBe(q.tier1Draw + Math.min(remainingLoss, poolCap, lifetimeHeadroom, p));
  }

  it("remaining loss binds when the loss is small", () => {
    const q = quote(SEWING, n(900_000), merchant(), pool());
    expectInvariant(q);
    expect(q.binding).toBe("remainingLoss");
    expect(q.tier2Draw).toBe(q.terms.remainingLoss);
    expect(q.uncovered).toBe(0);
  });

  it("10% of pool binds when the pool is small", () => {
    const m = merchant({ tier1: 0, lifetimeDeposits: n(10_000_000) });
    const q = quote(SEWING, n(1_000_000), m, pool(n(2_000_000)));
    expectInvariant(q);
    expect(q.binding).toBe("poolCap");
    expect(q.tier2Draw).toBe(applyBps(n(2_000_000), TIER2_DRAW_CAP_BPS));
    expect(q.tier2Draw).toBe(n(200_000));
  });

  it("lifetime headroom binds when the merchant has drawn most of 3x deposits", () => {
    const m = merchant({ tier1: 0, lifetimeDeposits: n(100_000), lifetimeTier2Drawn: n(250_000) });
    const q = quote(SEWING, n(1_000_000), m, pool());
    expectInvariant(q);
    expect(q.binding).toBe("lifetimeHeadroom");
    expect(q.tier2Draw).toBe(n(50_000));
  });

  it("the pool itself binds when it is empty", () => {
    const m = merchant({ tier1: 0 });
    const q = quote(SEWING, n(500_000), m, pool(0));
    expectInvariant(q);
    expect(q.binding).toBe("pool");
    expect(q.tier2Draw).toBe(0);
    expect(q.payout).toBeLessThanOrEqual(0 + q.tier1Draw);
  });

  it("refuses a claim above the declared value, a zero claim, or an unknown asset", () => {
    expect(() => quote(SEWING, n(1_200_001), merchant(), pool())).toThrow("InvalidClaimAmount");
    expect(() => quote(SEWING, 0, merchant(), pool())).toThrow("InvalidClaimAmount");
    expect(() => quote("0xnope", n(1), merchant(), pool())).toThrow("UnknownAsset");
  });
});

describe("lifetime mutual draws are cumulative per merchant", () => {
  it("three registered assets cannot extract more than 3x lifetime deposits in total", () => {
    let m = merchant({
      tier1: 0,
      lifetimeDeposits: n(100_000),
      assets: ["a", "b", "c"].map((id) => ({
        assetId: id,
        track: "machinery" as const,
        label: id,
        declaredValue: n(1_000_000),
      })),
    });
    let p = pool();
    let drawn = 0;
    for (const id of ["a", "b", "c"]) {
      const q = quote(id, n(1_000_000), m, p);
      drawn += q.tier2Draw;
      const result = settle(q, { ...m, tier1: 0 }, p);
      m = { ...result.merchant, tier1: 0 };
      p = result.pool;
    }
    expect(drawn).toBe(LIFETIME_DEPOSIT_MULTIPLE * n(100_000));
    expect(m.lifetimeTier2Drawn).toBe(n(300_000));
    expect(drawn).toBeLessThan(3 * LIFETIME_DEPOSIT_MULTIPLE * n(100_000));
  });
});

describe("instant settlement", () => {
  it("a mutual draw at or below 1% of pool settles instantly", () => {
    const p = pool(n(10_000_000));
    const threshold = applyBps(p.balance, INSTANT_TIER2_CAP_BPS);
    expect(threshold).toBe(n(100_000));
    const m = merchant({ tier1: 0 });
    expect(quote(SEWING, n(100_000), m, p).instant).toBe(true);
    expect(quote(SEWING, n(100_000) + 1, m, p).instant).toBe(false);
  });

  it("a claim covered entirely by Tier 1 is always instant and always free", () => {
    for (const balance of [0, n(1), SEED_POOL_KOBO]) {
      const q = quote(SEWING, n(595_000), merchant(), pool(balance));
      expect(q.tier2Draw).toBe(0);
      expect(q.instant).toBe(true);
      expect(q.settlementFee).toBe(0);
    }
  });

  it("settling credits the mutual draw net of fee into Tier 1", () => {
    const m = merchant();
    const p = pool();
    const q = quote(SEWING, n(900_000), m, p);
    const result = settle(q, m, p);
    expect(result.creditedToTier1).toBe(n(305_000) - n(4_575));
    expect(result.merchant.tier1).toBe(n(595_000) + n(300_425));
    expect(result.merchant.lifetimeTier2Drawn).toBe(n(305_000));
    expect(result.pool.balance).toBe(SEED_POOL_KOBO - n(305_000));
    expect(result.pool.feesCollected).toBe(n(4_575));
  });
});

describe("no operation goes negative or pays more than the pool", () => {
  it("holds across a long seeded random sequence", () => {
    let seed = 0x7e3a1;
    const rand = (max: number) => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed % max;
    };
    let m = merchant({
      assets: [0, 1, 2].map((i) => ({
        assetId: `asset-${i}`,
        track: "machinery" as const,
        label: `asset ${i}`,
        declaredValue: n(3_500_000),
      })),
    });
    let p = pool(n(5_000_000));
    for (let step = 0; step < 2_000; step++) {
      const action = rand(3);
      if (action === 0) {
        const result = deposit(m, p, 1 + rand(n(200_000)));
        m = result.merchant;
        p = result.pool;
      } else if (action === 1 && m.tier1 > 0) {
        const result = withdrawTier1(m, 1 + rand(m.tier1));
        expect(result.fee).toBe(0);
        m = result.merchant;
      } else {
        const q = quote(`asset-${rand(3)}`, 1 + rand(n(3_500_000)), m, p);
        expect(q.tier2Draw).toBeLessThanOrEqual(p.balance);
        expect(q.payout).toBeLessThanOrEqual(m.tier1 + p.balance);
        const result = settle(q, m, p);
        m = result.merchant;
        p = result.pool;
      }
      expect(m.tier1).toBeGreaterThanOrEqual(0);
      expect(p.balance).toBeGreaterThanOrEqual(0);
      expect(m.lifetimeTier2Drawn).toBeLessThanOrEqual(LIFETIME_DEPOSIT_MULTIPLE * m.lifetimeDeposits);
    }
  });
});

describe("reserve planning", () => {
  it("targets 30% for machinery and 20% for property, split 85/15 monthly", () => {
    const movable = planReserve(n(3_500_000), "movable", 12);
    expect(movable.target).toBe(n(1_050_000));
    expect(movable.monthly).toBe(n(87_500));
    expect(movable.monthlyTier1 + movable.monthlyTier2).toBe(movable.monthly);
    const property = planReserve(n(1_000_000), "property", 1);
    expect(property.target).toBe(n(200_000));
    expect(property.monthly).toBe(n(200_000));
  });

  it("rounds the monthly contribution up so the target is always reached", () => {
    const plan = planReserve(n(100_000), "movable", 7);
    expect(plan.monthly * 7).toBeGreaterThanOrEqual(plan.target);
    expect((plan.monthly - 1) * 7).toBeLessThan(plan.target);
  });
});
