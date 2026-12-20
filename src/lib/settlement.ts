/**
 * Settlement maths for Tèmi. Pure and deterministic: every amount is an
 * integer number of kobo, every percentage is basis points, and no function
 * here touches storage, the clock or the network.
 *
 * The solvency invariant:
 *   payout = tier1Draw + min(remainingLoss, 10% of pool,
 *                            3 x lifetimeDeposits - lifetimeTier2Drawn, pool)
 */

import {
  BPS_DENOMINATOR,
  INSTANT_TIER2_CAP_BPS,
  LIFETIME_DEPOSIT_MULTIPLE,
  PROTOCOL_SETTLEMENT_FEE_BPS,
  TARGET_RESERVE_MOVABLE_BPS,
  TARGET_RESERVE_PROPERTY_BPS,
  TIER1_SPLIT_BPS,
  TIER1_WITHDRAWAL_FEE_BPS,
  TIER2_DRAW_CAP_BPS,
} from "./constants";

/** An integer number of kobo. */
export type Kobo = number;

export type AssetTrack = "machinery" | "property";

export interface Asset {
  assetId: string;
  track: AssetTrack;
  label: string;
  /** Declared replacement value, kobo. */
  declaredValue: Kobo;
}

export interface MerchantBook {
  /** The merchant's own reserve. Withdrawable at any moment at 0.00%. */
  tier1: Kobo;
  /** What this merchant has paid into the mutual buffer. */
  tier2Contributed: Kobo;
  /** Every deposit the merchant has ever made, before the split. */
  lifetimeDeposits: Kobo;
  /** Every mutual draw the merchant has ever received, across all claims and assets. */
  lifetimeTier2Drawn: Kobo;
  assets: Asset[];
}

export interface PoolBook {
  /** Mutual buffer, kobo. */
  balance: Kobo;
  /** Settlement fees collected, kobo. */
  feesCollected: Kobo;
}

export class SettlementError extends Error {
  constructor(
    public readonly code: "InvalidClaimAmount" | "InvalidDepositAmount" | "InvalidWithdrawalAmount" | "UnknownAsset",
    public readonly args: readonly (string | number)[],
  ) {
    super(`${code}(${args.join(", ")})`);
    this.name = code;
  }
}

function assertKobo(value: number, label: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new TypeError(`${label} must be an integer number of kobo, got ${value}`);
  }
}

/** floor(amount x bps / 10000), exact for any safe integer amount. */
export function applyBps(amount: Kobo, bps: number): Kobo {
  assertKobo(amount, "amount");
  if (!Number.isInteger(bps)) throw new TypeError(`bps must be an integer, got ${bps}`);
  return Number((BigInt(amount) * BigInt(bps)) / BigInt(BPS_DENOMINATOR));
}

export interface Split {
  tier1: Kobo;
  tier2: Kobo;
}

/** Split a deposit 85/15. The parts always sum to the deposit, so no kobo drifts. */
export function splitDeposit(amount: Kobo): Split {
  assertKobo(amount, "amount");
  if (amount <= 0) throw new SettlementError("InvalidDepositAmount", [amount]);
  const tier1 = applyBps(amount, TIER1_SPLIT_BPS);
  return { tier1, tier2: amount - tier1 };
}

export interface DepositResult {
  merchant: MerchantBook;
  pool: PoolBook;
  split: Split;
}

export function deposit(merchant: MerchantBook, pool: PoolBook, amount: Kobo): DepositResult {
  const split = splitDeposit(amount);
  return {
    split,
    merchant: {
      ...merchant,
      tier1: merchant.tier1 + split.tier1,
      tier2Contributed: merchant.tier2Contributed + split.tier2,
      lifetimeDeposits: merchant.lifetimeDeposits + amount,
    },
    pool: { ...pool, balance: pool.balance + split.tier2 },
  };
}

export interface WithdrawalResult {
  merchant: MerchantBook;
  amount: Kobo;
  fee: Kobo;
}

/** Withdraw any amount of Tier 1. No notice, no lock-up, no penalty: the fee is 0. */
export function withdrawTier1(merchant: MerchantBook, amount: Kobo): WithdrawalResult {
  assertKobo(amount, "amount");
  if (amount <= 0 || amount > merchant.tier1) {
    throw new SettlementError("InvalidWithdrawalAmount", [amount, merchant.tier1]);
  }
  const fee = applyBps(amount, TIER1_WITHDRAWAL_FEE_BPS);
  return { merchant: { ...merchant, tier1: merchant.tier1 - amount }, amount, fee };
}

/** The settlement fee: 1.50% of the Tier 2 draw, and nothing on Tier 1. */
export function settlementFee(tier2Draw: Kobo): Kobo {
  return applyBps(tier2Draw, PROTOCOL_SETTLEMENT_FEE_BPS);
}

export type BindingTerm = "remainingLoss" | "poolCap" | "lifetimeHeadroom" | "pool";

export interface InvariantTerms {
  remainingLoss: Kobo;
  /** 10% of the pool. */
  poolCap: Kobo;
  /** 3 x lifetimeDeposits - lifetimeTier2Drawn, never below zero. */
  lifetimeHeadroom: Kobo;
  pool: Kobo;
}

export interface Quote {
  assetId: string;
  claimedLoss: Kobo;
  tier1Draw: Kobo;
  tier2Draw: Kobo;
  terms: InvariantTerms;
  binding: BindingTerm;
  /** tier1Draw + tier2Draw: the invariant's payout. */
  payout: Kobo;
  settlementFee: Kobo;
  /** payout - settlementFee: what the loss is met with. */
  netPayout: Kobo;
  /** Loss left uncovered after both tiers. */
  uncovered: Kobo;
  /** True when the mutual draw is at or below 1% of the pool. */
  instant: boolean;
  /** 1% of the pool, the instant threshold, kobo. */
  instantThreshold: Kobo;
}

/**
 * Quote a claim against a registered asset.
 * A loss covered entirely by Tier 1 draws nothing from the pool, so its fee is 0
 * and it is always instant.
 */
export function quote(assetId: string, claimedLoss: Kobo, merchant: MerchantBook, pool: PoolBook): Quote {
  assertKobo(claimedLoss, "claimedLoss");
  const asset = merchant.assets.find((a) => a.assetId === assetId);
  if (!asset) throw new SettlementError("UnknownAsset", [assetId]);
  if (claimedLoss <= 0 || claimedLoss > asset.declaredValue) {
    throw new SettlementError("InvalidClaimAmount", [claimedLoss, asset.declaredValue]);
  }

  const tier1Draw = Math.min(claimedLoss, merchant.tier1);
  const poolBalance = Math.max(0, pool.balance);
  const terms: InvariantTerms = {
    remainingLoss: claimedLoss - tier1Draw,
    poolCap: applyBps(poolBalance, TIER2_DRAW_CAP_BPS),
    lifetimeHeadroom: Math.max(0, LIFETIME_DEPOSIT_MULTIPLE * merchant.lifetimeDeposits - merchant.lifetimeTier2Drawn),
    pool: poolBalance,
  };
  const tier2Draw = Math.min(terms.remainingLoss, terms.poolCap, terms.lifetimeHeadroom, terms.pool);

  let binding: BindingTerm;
  if (terms.pool === tier2Draw && terms.pool === 0) binding = "pool";
  else if (terms.remainingLoss === tier2Draw) binding = "remainingLoss";
  else if (terms.lifetimeHeadroom === tier2Draw) binding = "lifetimeHeadroom";
  else if (terms.poolCap === tier2Draw) binding = "poolCap";
  else binding = "pool";

  const fee = settlementFee(tier2Draw);
  const payout = tier1Draw + tier2Draw;
  const instantThreshold = applyBps(poolBalance, INSTANT_TIER2_CAP_BPS);

  return {
    assetId,
    claimedLoss,
    tier1Draw,
    tier2Draw,
    terms,
    binding,
    payout,
    settlementFee: fee,
    netPayout: payout - fee,
    uncovered: claimedLoss - payout,
    instant: tier2Draw <= instantThreshold,
    instantThreshold,
  };
}

export interface SettlementResult {
  merchant: MerchantBook;
  pool: PoolBook;
  /** What lands in Tier 1 from the mutual buffer, net of the fee. */
  creditedToTier1: Kobo;
}

/**
 * Apply a quote. The Tier 1 portion is the merchant's own reserve released for
 * this loss: it stays in Tier 1 and stays withdrawable. The mutual draw, net of
 * the fee, is credited into Tier 1. Withdrawal to a bank is a separate step.
 */
export function settle(q: Quote, merchant: MerchantBook, pool: PoolBook): SettlementResult {
  const creditedToTier1 = q.tier2Draw - q.settlementFee;
  return {
    creditedToTier1,
    merchant: {
      ...merchant,
      tier1: merchant.tier1 + creditedToTier1,
      lifetimeTier2Drawn: merchant.lifetimeTier2Drawn + q.tier2Draw,
    },
    pool: {
      balance: pool.balance - q.tier2Draw,
      feesCollected: pool.feesCollected + q.settlementFee,
    },
  };
}

export type ReserveCategory = "movable" | "property";

export function reserveTargetBps(category: ReserveCategory): number {
  return category === "movable" ? TARGET_RESERVE_MOVABLE_BPS : TARGET_RESERVE_PROPERTY_BPS;
}

export interface ReservePlan {
  target: Kobo;
  monthly: Kobo;
  monthlyTier1: Kobo;
  monthlyTier2: Kobo;
}

/** Reserve target for an asset and the monthly contribution that funds it. */
export function planReserve(replacementValue: Kobo, category: ReserveCategory, months: number): ReservePlan {
  assertKobo(replacementValue, "replacementValue");
  if (!Number.isInteger(months) || months < 1) throw new RangeError(`months must be a positive integer, got ${months}`);
  const target = applyBps(replacementValue, reserveTargetBps(category));
  const monthly = Number((BigInt(target) + BigInt(months) - BigInt(1)) / BigInt(months));
  const split = monthly > 0 ? splitDeposit(monthly) : { tier1: 0, tier2: 0 };
  return { target, monthly, monthlyTier1: split.tier1, monthlyTier2: split.tier2 };
}
