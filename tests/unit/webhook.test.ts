import { describe, expect, it } from "vitest";
import { hmacSha512Hex, utf8 } from "@/lib/hashing";
import { nairaToKobo as n } from "@/lib/format";
import { MemoryCreditStore, handlePaystackWebhook } from "@/lib/rail/webhook";

// A throwaway HMAC key for tests. Not a Paystack key.
const SECRET = "webhook-test-signing-key-not-a-real-credential";

function payload(reference: string, amount: number) {
  return JSON.stringify({
    event: "charge.success",
    data: {
      reference,
      amount,
      currency: "NGN",
      status: "success",
      paid_at: "2026-12-20T10:00:00.000Z",
      channel: "dedicated_nuban",
      customer: { customer_code: "CUS_demo" },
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
    expect(store.forCustomer("CUS_demo")).toHaveLength(1);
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
  });

  it("verifies before parsing, so a signed non-JSON body is the only malformed case", async () => {
    const store = new MemoryCreditStore();
    expect((await deliver(store, "{not json", "00")).status).toBe(401);
    expect((await deliver(store, "{not json")).status).toBe(400);
  });

  it("ignores events that do not move money, and refuses when unconfigured", async () => {
    const store = new MemoryCreditStore();
    const body = JSON.stringify({ event: "transfer.success", data: { reference: "t1", amount: 100 } });
    expect((await deliver(store, body)).body.ignored).toBe("transfer.success");
    const unconfigured = await handlePaystackWebhook({ rawBody: utf8(body), signature: "00", secret: undefined, store });
    expect(unconfigured.status).toBe(503);
  });
});
