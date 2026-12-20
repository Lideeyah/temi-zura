import { buildBankTransferCharge, depositState, DepositRequestError, readDepositAccount, type ChargeData } from "@/lib/rail/charge";
import { creditStore } from "@/lib/rail/server/credit-store";
import { jsonError, paystack, RailError } from "@/lib/rail/server/paystack";
import type { DepositAccountResponse, DepositStatusResponse } from "@/lib/rail/types";

/**
 * Start one deposit: ask Paystack's Charge API for an account number tied to
 * this amount. The number is temporary and expires; it is not the merchant's.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { merchantId?: unknown; email?: unknown; amount?: unknown } | null;
    let charge;
    try {
      charge = buildBankTransferCharge({
        merchantId: String(body?.merchantId ?? ""),
        email: String(body?.email ?? ""),
        amount: body?.amount as number,
      });
    } catch (error) {
      if (error instanceof DepositRequestError) throw new RailError("InvalidDepositRequest", error.message, 400);
      throw error;
    }

    const data = await paystack<ChargeData>("/charge", { method: "POST", body: charge });
    let account;
    try {
      account = readDepositAccount(data, charge);
    } catch (error) {
      throw new RailError("UnexpectedChargeResponse", (error as Error).message);
    }

    const response: DepositAccountResponse = { ok: true, amount: charge.amount, ...account };
    return Response.json(response);
  } catch (error) {
    return jsonError(error);
  }
}

interface VerifiedTransaction {
  reference: string;
  status: string;
  amount: number;
  currency: string;
  paid_at: string | null;
}

/**
 * Where one deposit stands. The signed webhook is the source of truth; when it
 * has not reached this instance, read the transaction back from Paystack.
 */
export async function GET(request: Request) {
  try {
    const reference = new URL(request.url).searchParams.get("reference");
    if (!reference || !/^[A-Za-z0-9_.=-]{6,100}$/.test(reference)) {
      throw new RailError("InvalidReference", "A Paystack reference is required.", 400);
    }

    const recorded = creditStore.get(reference);
    if (recorded) {
      const body: DepositStatusResponse = {
        ok: true,
        reference,
        state: "paid",
        amount: recorded.amount,
        paidAt: recorded.paidAt,
        confirmedBy: "webhook",
      };
      return Response.json(body);
    }

    const tx = await paystack<VerifiedTransaction>(`/transaction/verify/${encodeURIComponent(reference)}`);
    const state = depositState(tx.status);
    const paidUsable = state === "paid" && tx.currency === "NGN" && Number.isSafeInteger(tx.amount) && tx.amount > 0;
    const body: DepositStatusResponse = {
      ok: true,
      reference,
      state: state === "paid" && !paidUsable ? "failed" : state,
      paystackStatus: tx.status,
      ...(paidUsable ? { amount: tx.amount, paidAt: tx.paid_at ?? undefined, confirmedBy: "paystack" as const } : {}),
    };
    return Response.json(body);
  } catch (error) {
    return jsonError(error);
  }
}
