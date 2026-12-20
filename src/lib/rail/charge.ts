/**
 * One deposit by bank transfer, through Paystack's Charge API.
 *
 * Paystack issues an account number for this one charge. It is tied to the
 * exact amount and expires a short while later; it is not a standing account
 * the merchant keeps. Pure functions only, so the request and the reading of
 * the response can be tested without the network.
 */

import { nairaToKobo } from "../format";

/** How long the account number for one deposit stays valid. */
export const DEPOSIT_WINDOW_MINUTES = 30;
export const MIN_DEPOSIT_KOBO = nairaToKobo(100);
export const MAX_DEPOSIT_KOBO = nairaToKobo(5_000_000);

export interface ChargeRequest {
  email: string;
  amount: number;
  currency: "NGN";
  bank_transfer: { account_expires_at: string };
  metadata: { merchantId: string; source: string };
}

export class DepositRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidDepositRequest";
  }
}

export function depositAmountError(amount: unknown): string | null {
  if (typeof amount !== "number" || !Number.isSafeInteger(amount)) return "The amount must be a whole number of kobo.";
  if (amount < MIN_DEPOSIT_KOBO) return "The smallest deposit is ₦100.";
  if (amount > MAX_DEPOSIT_KOBO) return "The largest deposit in the sandbox is ₦5,000,000.";
  return null;
}

export function buildBankTransferCharge(input: { merchantId: string; email: string; amount: number; now?: Date }): ChargeRequest {
  if (!/^[a-z0-9-]{1,40}$/.test(input.merchantId)) throw new DepositRequestError("A merchant id is required.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) throw new DepositRequestError("A valid email is required.");
  const amountError = depositAmountError(input.amount);
  if (amountError) throw new DepositRequestError(amountError);

  const now = input.now ?? new Date();
  return {
    email: input.email,
    amount: input.amount,
    currency: "NGN",
    bank_transfer: { account_expires_at: new Date(now.getTime() + DEPOSIT_WINDOW_MINUTES * 60_000).toISOString() },
    metadata: { merchantId: input.merchantId, source: "temi-sandbox" },
  };
}

/** The part of Paystack's charge response this app reads. */
export interface ChargeData {
  reference?: string;
  status?: string;
  account_number?: string | null;
  account_name?: string | null;
  account_expires_at?: string | null;
  bank?: { name?: string | null } | null;
  display_text?: string;
}

export interface DepositAccount {
  reference: string;
  accountNumber: string;
  accountName: string;
  bankName: string;
  /** When the account number stops accepting this deposit. */
  expiresAt: string;
}

/** Read the account Paystack issued for this charge, or say plainly what is missing. */
export function readDepositAccount(data: ChargeData, requested: ChargeRequest): DepositAccount {
  if (!data.reference) throw new Error("Paystack did not return a reference for this charge.");
  if (data.status !== "pending_bank_transfer") {
    throw new Error(`Paystack answered with status "${data.status ?? "none"}" instead of pending_bank_transfer.`);
  }
  if (!data.account_number) throw new Error("Paystack did not return an account number for this charge.");
  return {
    reference: data.reference,
    accountNumber: data.account_number,
    accountName: data.account_name ?? "",
    bankName: data.bank?.name ?? "",
    expiresAt: data.account_expires_at ?? requested.bank_transfer.account_expires_at,
  };
}

/** Paystack transaction statuses, reduced to what the deposit panel needs. */
export function depositState(paystackStatus: string | undefined): "waiting" | "paid" | "failed" {
  if (paystackStatus === "success") return "paid";
  if (paystackStatus === "failed" || paystackStatus === "abandoned" || paystackStatus === "reversed") return "failed";
  return "waiting";
}
