import type { Kobo } from "../settlement";

/** A partial loss: three quarters of what the asset was declared at. */
export const SUGGESTED_LOSS_BPS = 7_500;

/**
 * The claimed loss the claim sheet suggests for an asset. It depends on the
 * asset alone, never on the merchant's balances: a deposit must not change what
 * is being claimed, only how the claim is paid.
 */
export function suggestedClaimLoss(asset: { declaredValue: Kobo }): Kobo {
  return Number((BigInt(asset.declaredValue) * BigInt(SUGGESTED_LOSS_BPS)) / 10_000n);
}
