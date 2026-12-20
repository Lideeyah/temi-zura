"use client";

import { useSyncExternalStore } from "react";
import { deposit, settle, withdrawTier1, type MerchantBook, type Quote, type Split } from "../settlement";
import { seedState, type DemoState, type LedgerEntry, type Merchant, type MerchantId, type PendingDeposit, type RegisteredAsset } from "./seed";

const STORAGE_KEY = "temi.demo.v1";

let state: DemoState | null = null;
const listeners = new Set<() => void>();

function read(): DemoState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed?.version === 1 && parsed.merchants?.["mama-tunde"] && parsed.merchants?.chidi) return parsed;
    }
  } catch {
    // Corrupt or unavailable storage falls back to the seed.
  }
  const seeded = seedState();
  write(seeded);
  return seeded;
}

function write(next: DemoState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode or a full quota: the demo keeps working in memory.
  }
}

function emit() {
  for (const listener of listeners) listener();
}

function getSnapshot(): DemoState {
  if (!state) state = read();
  return state;
}

function getServerSnapshot(): DemoState | null {
  return null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      state = read();
      emit();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The demo state, or null during server render and hydration. */
export function useDemo(): DemoState | null {
  return useSyncExternalStore<DemoState | null>(subscribe, getSnapshot, getServerSnapshot);
}

export function getDemo(): DemoState {
  return getSnapshot();
}

function update(mutator: (s: DemoState) => DemoState): DemoState {
  const next = mutator(getSnapshot());
  state = next;
  write(next);
  emit();
  return next;
}

function entryId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function withEntry(s: DemoState, entry: Omit<LedgerEntry, "id" | "at"> & { at?: string }): DemoState {
  return { ...s, ledger: [{ id: entryId(), at: entry.at ?? new Date().toISOString(), ...entry }, ...s.ledger] };
}

/** Copy the numeric balances from a settlement result onto a merchant, keeping its registered assets. */
function withBook(merchant: Merchant, next: MerchantBook): Merchant {
  return {
    ...merchant,
    book: {
      ...merchant.book,
      tier1: next.tier1,
      tier2Contributed: next.tier2Contributed,
      lifetimeDeposits: next.lifetimeDeposits,
      lifetimeTier2Drawn: next.lifetimeTier2Drawn,
    },
  };
}

function withMerchant(s: DemoState, id: MerchantId, merchant: Merchant): DemoState {
  return { ...s, merchants: { ...s.merchants, [id]: merchant } };
}

export function activeMerchant(s: DemoState): Merchant {
  return s.merchants[s.activeMerchantId];
}

export const actions = {
  switchMerchant(id: MerchantId) {
    update((s) => ({ ...s, activeMerchantId: id }));
  },

  reset() {
    const active = state?.activeMerchantId;
    update(() => {
      const seeded = seedState();
      return active ? { ...seeded, activeMerchantId: active } : seeded;
    });
  },

  /** Withdraw from Tier 1. Free under every condition. */
  withdraw(
    merchantId: MerchantId,
    amount: number,
    destination: { mode: "in-app"; reason?: string } | { mode: "bank"; reference: string; bank: string; account: string },
  ) {
    return update((s) => {
      const merchant = s.merchants[merchantId];
      const result = withdrawTier1(merchant.book, amount);
      const next = withMerchant(s, merchantId, withBook(merchant, result.merchant));
      return withEntry(next, {
        merchantId,
        kind: "withdrawal",
        status: "ok",
        title: destination.mode === "bank" ? "Withdrawal dispatched to bank" : "Withdrawal settled in-app",
        detail:
          destination.mode === "bank"
            ? `Paystack transfer to ${destination.bank} ${destination.account} · no notice · no penalty`
            : `Settled against Tier 1 in-app, not dispatched to a bank${destination.reason ? ` · ${destination.reason}` : ""}`,
        amount,
        tier1Delta: -amount,
        fee: result.fee,
        reference: destination.mode === "bank" ? destination.reference : undefined,
      });
    });
  },

  /**
   * Credit a deposit, split 85/15. A reference is credited once: delivering the
   * same reference again changes nothing and returns null.
   */
  credit(merchantId: MerchantId, amount: number, reference: string, source: string): Split | null {
    let split: Split | null = null;
    update((s) => {
      if (s.creditedReferences.includes(reference)) return s;
      const merchant = s.merchants[merchantId];
      const result = deposit(merchant.book, s.pool, amount);
      split = result.split;
      const next: DemoState = {
        ...withMerchant(s, merchantId, withBook(merchant, result.merchant)),
        pool: result.pool,
        creditedReferences: [...s.creditedReferences, reference],
      };
      return withEntry(next, {
        merchantId,
        kind: "deposit",
        status: "ok",
        title: "Deposit split 85/15",
        detail: source,
        amount,
        tier1Delta: result.split.tier1,
        tier2Delta: result.split.tier2,
        fee: 0,
        reference,
      });
    });
    return split;
  },

  registerAsset(merchantId: MerchantId, asset: RegisteredAsset, detail: string) {
    update((s) => {
      const merchant = s.merchants[merchantId];
      const assets = [asset, ...merchant.book.assets.filter((a) => a.assetId !== asset.assetId)];
      const next = withMerchant(s, merchantId, { ...merchant, book: { ...merchant.book, assets } });
      return withEntry(next, {
        merchantId,
        kind: "registration",
        status: "ok",
        title: `Registered ${asset.label}`,
        detail,
        hash: asset.assetId,
      });
    });
  },

  recordSweep(merchantId: MerchantId, entry: { status: "ok" | "refused"; title: string; detail: string; hash?: string }) {
    update((s) => withEntry(s, { merchantId, kind: "sweep", ...entry }));
  },

  /** Apply a quote. Instant claims credit Tier 1 now; larger ones are recorded as pending review. */
  settleClaim(merchantId: MerchantId, q: Quote, evidenceHash: string) {
    let credited = 0;
    update((s) => {
      const merchant = s.merchants[merchantId];
      if (!q.instant) {
        return withEntry(s, {
          merchantId,
          kind: "settlement",
          status: "pending",
          title: "Claim queued for review",
          detail: "Mutual draw above 1% of the pool clears after review",
          amount: q.claimedLoss,
          hash: evidenceHash,
        });
      }
      const result = settle(q, merchant.book, s.pool);
      credited = result.creditedToTier1;
      const next: DemoState = {
        ...withMerchant(s, merchantId, withBook(merchant, result.merchant)),
        pool: result.pool,
      };
      return withEntry(next, {
        merchantId,
        kind: "settlement",
        status: "ok",
        title: q.tier2Draw === 0 ? "Claim settled from own reserve" : "Claim settled instantly",
        detail:
          q.tier2Draw === 0
            ? "Covered entirely by Tier 1 · no pool draw · no fee"
            : "Tier 1 released · mutual draw credited to Tier 1, net of fee",
        amount: q.netPayout,
        tier1Delta: result.creditedToTier1,
        tier2Delta: -q.tier2Draw,
        fee: q.settlementFee,
        hash: evidenceHash,
      });
    });
    return credited;
  },

  /** Hold, or clear, the one deposit a merchant has in flight. */
  setPendingDeposit(merchantId: MerchantId, pendingDeposit: PendingDeposit | undefined) {
    update((s) => withMerchant(s, merchantId, { ...s.merchants[merchantId], pendingDeposit }));
  },
};
