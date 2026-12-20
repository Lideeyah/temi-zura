import { describe, expect, it } from "vitest";
import { nairaToKobo as n } from "@/lib/format";
import {
  buildBankTransferCharge,
  DEPOSIT_WINDOW_MINUTES,
  depositState,
  readDepositAccount,
  type ChargeData,
} from "@/lib/rail/charge";

const NOW = new Date("2026-12-20T10:00:00.000Z");

describe("bank transfer charge request", () => {
  it("sends the email, the amount in kobo and an expiry a short way ahead", () => {
    const charge = buildBankTransferCharge({ merchantId: "mama-tunde", email: "mama-tunde@example.com", amount: n(50_000), now: NOW });
    expect(charge.email).toBe("mama-tunde@example.com");
    expect(charge.amount).toBe(5_000_000);
    expect(charge.currency).toBe("NGN");
    expect(new Date(charge.bank_transfer.account_expires_at).getTime() - NOW.getTime()).toBe(DEPOSIT_WINDOW_MINUTES * 60_000);
    expect(charge.metadata.merchantId).toBe("mama-tunde");
  });

  it("refuses amounts that are not whole kobo or out of range, and bad identities", () => {
    const base = { merchantId: "chidi", email: "chidi@example.com", now: NOW };
    expect(() => buildBankTransferCharge({ ...base, amount: 100.5 })).toThrow(/whole number of kobo/);
    expect(() => buildBankTransferCharge({ ...base, amount: n(99) })).toThrow(/smallest/);
    expect(() => buildBankTransferCharge({ ...base, amount: n(5_000_001) })).toThrow(/largest/);
    expect(() => buildBankTransferCharge({ ...base, email: "nope", amount: n(1_000) })).toThrow(/email/);
    expect(() => buildBankTransferCharge({ ...base, merchantId: "../x", amount: n(1_000) })).toThrow(/merchant/);
  });
});

describe("reading Paystack's charge response", () => {
  const charge = buildBankTransferCharge({ merchantId: "chidi", email: "chidi@example.com", amount: n(10_000), now: NOW });

  it("takes the reference, account number, account name and bank name", () => {
    const data: ChargeData = {
      reference: "ref_abc123",
      status: "pending_bank_transfer",
      account_number: "1238075049",
      account_name: "PAYSTACK CHECKOUT",
      account_expires_at: "2026-12-20T10:30:00.000Z",
      bank: { name: "Paystack-Titan" },
    };
    expect(readDepositAccount(data, charge)).toEqual({
      reference: "ref_abc123",
      accountNumber: "1238075049",
      accountName: "PAYSTACK CHECKOUT",
      bankName: "Paystack-Titan",
      expiresAt: "2026-12-20T10:30:00.000Z",
    });
  });

  it("falls back to the requested expiry and names what is missing", () => {
    const data: ChargeData = { reference: "ref_x12345", status: "pending_bank_transfer", account_number: "1238075049" };
    expect(readDepositAccount(data, charge).expiresAt).toBe(charge.bank_transfer.account_expires_at);
    expect(() => readDepositAccount({ ...data, account_number: null }, charge)).toThrow(/account number/);
    expect(() => readDepositAccount({ ...data, status: "send_otp" }, charge)).toThrow(/send_otp/);
    expect(() => readDepositAccount({ ...data, reference: undefined }, charge)).toThrow(/reference/);
  });

  it("maps transaction statuses to waiting, paid or failed", () => {
    expect(depositState("success")).toBe("paid");
    expect(depositState("pending")).toBe("waiting");
    expect(depositState("ongoing")).toBe("waiting");
    expect(depositState(undefined)).toBe("waiting");
    expect(depositState("abandoned")).toBe("failed");
    expect(depositState("failed")).toBe("failed");
    expect(depositState("reversed")).toBe("failed");
  });
});
