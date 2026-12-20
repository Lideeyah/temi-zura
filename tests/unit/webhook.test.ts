import { describe, expect, it } from "vitest";
import { hmacSha512Hex, utf8 } from "@/lib/hashing";
import { nairaToKobo as n } from "@/lib/format";
import { MemoryCreditStore, handlePaystackWebhook } from "@/lib/rail/webhook";

// A throwaway HMAC key for tests. Not a Paystack key.
const SECRET = "webhook-test-signing-key-not-a-real-credential";

/** A charge.success event as Paystack sends it for a Charge API bank transfer. */
function payload(reference: string, amount: number) {
  return JSON.stringify({
    event: "charge.success",
    data: {
      id: 4099260516,
      domain: "test",
      status: "success",
      reference,
      amount,
      gateway_response: "Approved",
      paid_at: "2026-12-20T10:00:00.000Z",
      created_at: "2026-12-20T09:59:51.000Z",
      channel: "bank_transfer",
      currency: "NGN",
      metadata: { merchantId: "mama-tunde", source: "temi-sandbox" },
      fees: 0,
      customer: { id: 181873746, email: "mama-tunde@example.com", customer_code: "CUS_demo" },
      authorization: {
        authorization_code: "AUTH_demo",
        channel: "bank_transfer",
        bank: null,
        receiver_bank_account_number: "1238075049",
        receiver_bank: "Test Bank",
        sender_name: "Test Sender",
        sender_bank: "Test Bank",
      },
    },
  });
}

async function deliver(store: MemoryCreditStore, body: string, signature?: string) {
  const rawBody = utf8(body);
  return handlePaystackWebhook({
    rawBody,
    signature: signature ?? (await hmacSha512Hex(SECRET, rawBody)),
    secret: SECRET,
    store,
  });
}

describe("paystack webhook", () => {
  it("a correctly signed payload credits and splits 85/15", async () => {
    const store = new MemoryCreditStore();
    const result = await deliver(store, payload("ref_100k", n(100_000)));
    expect(result.status).toBe(200);
    expect(result.body.credited).toBe(true);
    expect(result.body.credit?.split).toEqual({ tier1: n(85_000), tier2: n(15_000) });
    expect(result.body.credit?.reference).toBe("ref_100k");
    expect(result.body.credit?.event).toBe("charge.success");
    expect(result.body.credit?.accountNumber).toBe("1238075049");
    expect(store.get("ref_100k")?.amount).toBe(n(100_000));
  });

  it("a payload with a tampered body is rejected", async () => {
    const store = new MemoryCreditStore();
    const original = payload("ref_tamper", n(1_000));
    const signature = await hmacSha512Hex(SECRET, utf8(original));
    const tampered = original.replace(String(n(1_000)), String(n(1_000_000)));
    const result = await deliver(store, tampered, signature);
    expect(result.status).toBe(401);
    expect(result.body.error).toBe("InvalidSignature");
    expect(store.all()).toHaveLength(0);
  });

  it("a payload with a wrong signature is rejected", async () => {
    const store = new MemoryCreditStore();
    const body = payload("ref_wrong", n(5_000));
    const wrong = await hmacSha512Hex("some-other-key", utf8(body));
    expect((await deliver(store, body, wrong)).status).toBe(401);
    expect((await deliver(store, body, "not-hex")).status).toBe(401);
    expect(
      (await handlePaystackWebhook({ rawBody: utf8(body), signature: null, secret: SECRET, store })).status,
    ).toBe(401);
    expect(store.all()).toHaveLength(0);
  });

  it("the same reference delivered twice credits exactly once", async () => {
    const store = new MemoryCreditStore();
    const body = payload("ref_twice", n(50_000));
    const first = await deliver(store, body);
    const second = await deliver(store, body);
    expect(first.body.credited).toBe(true);
    expect(second.status).toBe(200);
    expect(second.body.credited).toBe(false);
    expect(second.body.duplicate).toBe(true);
    expect(store.all()).toHaveLength(1);
    expect(store.get("ref_twice")?.split.tier1).toBe(n(42_500));
  });

  it("verifies before parsing, so a signed non-JSON body is the only malformed case", async () => {
    const store = new MemoryCreditStore();
    expect((await deliver(store, "{not json", "00")).status).toBe(401);
    expect((await deliver(store, "{not json")).status).toBe(400);
  });

  it("ignores events that do not move money, and refuses when unconfigured", async () => {
    const store = new MemoryCreditStore();
    const body = JSON.stringify({ event: "transfer.success", data: { reference: "t1", amount: 100 } });
    const pending = JSON.stringify({ event: "charge.pending", data: { reference: "t2", amount: 100 } });
    expect((await deliver(store, pending)).body.ignored).toBe("charge.pending");
    expect((await deliver(store, body)).body.ignored).toBe("transfer.success");
    const unconfigured = await handlePaystackWebhook({ rawBody: utf8(body), signature: "00", secret: undefined, store });
    expect(unconfigured.status).toBe(503);
  });
});

describe("charge.success edge cases", () => {
  it("a charge.success without a usable amount is refused, not credited", async () => {
    const store = new MemoryCreditStore();
    const body = JSON.stringify({ event: "charge.success", data: { reference: "ref_bad", amount: -5, currency: "NGN" } });
    expect((await deliver(store, body)).status).toBe(400);
    expect(store.all()).toHaveLength(0);
  });

  it("a different reference for the same amount is a separate deposit", async () => {
    const store = new MemoryCreditStore();
    await deliver(store, payload("ref_a", n(20_000)));
    await deliver(store, payload("ref_b", n(20_000)));
    expect(store.all()).toHaveLength(2);
  });
});
