/**
 * Paystack webhook handling, independent of the HTTP framework so it can be
 * tested directly.
 *
 * The signature is HMAC-SHA512 of the raw request bytes, keyed with the secret
 * key, compared before the body is parsed. The Paystack reference is the
 * idempotency key: a reference is credited once, however many times it arrives.
 */

import { hmacSha512Hex, timingSafeEqualHex } from "../hashing";
import { splitDeposit, type Split } from "../settlement";

export interface RailCredit {
  reference: string;
  /** Gross amount, kobo. */
  amount: number;
  split: Split;
  customerCode: string | null;
  accountNumber: string | null;
  paidAt: string;
  event: string;
}

export interface CreditStore {
  has(reference: string): boolean | Promise<boolean>;
  record(credit: RailCredit): void | Promise<void>;
}

export interface WebhookResult {
  status: 200 | 400 | 401 | 503;
  body: { ok: boolean; error?: string; credited?: boolean; duplicate?: boolean; credit?: RailCredit; ignored?: string };
}

/** Events that move money into a merchant's reserve. */
const CREDIT_EVENTS = new Set(["charge.success"]);

export async function verifySignature(rawBody: Uint8Array, signature: string | null, secret: string): Promise<boolean> {
  if (!signature || !/^[0-9a-f]+$/i.test(signature)) return false;
  const expected = await hmacSha512Hex(secret, rawBody);
  return timingSafeEqualHex(expected, signature);
}

interface PaystackEvent {
  event?: string;
  data?: {
    reference?: string;
    amount?: number;
    currency?: string;
    status?: string;
    paid_at?: string;
    customer?: { customer_code?: string };
    authorization?: { receiver_bank_account_number?: string };
    metadata?: { receiver_account_number?: string } | null;
  };
}

export async function handlePaystackWebhook(input: {
  rawBody: Uint8Array;
  signature: string | null;
  secret: string | undefined;
  store: CreditStore;
}): Promise<WebhookResult> {
  if (!input.secret) return { status: 503, body: { ok: false, error: "RailNotConfigured" } };

  // Verify over the raw bytes, before any parsing.
  if (!(await verifySignature(input.rawBody, input.signature, input.secret))) {
    return { status: 401, body: { ok: false, error: "InvalidSignature" } };
  }

  let payload: PaystackEvent;
  try {
    payload = JSON.parse(new TextDecoder().decode(input.rawBody)) as PaystackEvent;
  } catch {
    return { status: 400, body: { ok: false, error: "MalformedPayload" } };
  }

  const event = payload.event ?? "unknown";
  if (!CREDIT_EVENTS.has(event)) return { status: 200, body: { ok: true, ignored: event } };

  const data = payload.data ?? {};
  const reference = data.reference;
  const amount = data.amount;
  if (!reference || typeof amount !== "number" || !Number.isSafeInteger(amount) || amount <= 0) {
    return { status: 400, body: { ok: false, error: "InvalidCreditPayload" } };
  }
  if (data.currency && data.currency !== "NGN") {
    return { status: 200, body: { ok: true, ignored: `currency ${data.currency}` } };
  }

  if (await input.store.has(reference)) {
    return { status: 200, body: { ok: true, credited: false, duplicate: true } };
  }

  const credit: RailCredit = {
    reference,
    amount,
    split: splitDeposit(amount),
    customerCode: data.customer?.customer_code ?? null,
    accountNumber: data.authorization?.receiver_bank_account_number ?? data.metadata?.receiver_account_number ?? null,
    paidAt: data.paid_at ?? new Date().toISOString(),
    event,
  };
  await input.store.record(credit);
  return { status: 200, body: { ok: true, credited: true, credit } };
}

/**
 * In-memory credit store, one per server instance. The deposit status route reads
 * it first; when the webhook landed on another instance, it falls back to asking
 * Paystack directly.
 */
export class MemoryCreditStore implements CreditStore {
  private readonly credits = new Map<string, RailCredit>();
  has(reference: string) {
    return this.credits.has(reference);
  }
  record(credit: RailCredit) {
    this.credits.set(credit.reference, credit);
  }
  get(reference: string): RailCredit | undefined {
    return this.credits.get(reference);
  }
  all(): RailCredit[] {
    return [...this.credits.values()];
  }
}
