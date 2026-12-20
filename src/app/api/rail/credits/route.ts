import { creditStore } from "@/lib/rail/server/credit-store";
import { jsonError, paystack, RailError } from "@/lib/rail/server/paystack";
import type { CreditView, CreditsResponse } from "@/lib/rail/types";

interface Transaction {
  reference: string;
  amount: number;
  currency: string;
  status: string;
  paid_at: string | null;
  channel?: string;
  customer?: { customer_code?: string };
}

/**
 * Credits for one customer: those the webhook has recorded on this instance,
 * plus successful transactions read back from Paystack. The browser applies
 * each reference once.
 */
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const code = params.get("customer");
    const id = params.get("id");
    if (!code || !/^CUS_[a-z0-9]+$/i.test(code)) {
      throw new RailError("InvalidCustomer", "A Paystack customer code is required.", 400);
    }

    const byReference = new Map<string, CreditView>();
    for (const c of creditStore.forCustomer(code)) {
      byReference.set(c.reference, { reference: c.reference, amount: c.amount, paidAt: c.paidAt, source: "webhook" });
    }

    const query = new URLSearchParams({ status: "success", perPage: "50" });
    if (id && /^\d+$/.test(id)) query.set("customer", id);
    const transactions = await paystack<Transaction[]>(`/transaction?${query}`);
    for (const t of transactions) {
      if (t.customer?.customer_code !== code || t.currency !== "NGN" || t.status !== "success") continue;
      if (!Number.isSafeInteger(t.amount) || t.amount <= 0) continue;
      if (!byReference.has(t.reference)) {
        byReference.set(t.reference, { reference: t.reference, amount: t.amount, paidAt: t.paid_at ?? "", source: "transaction" });
      }
    }

    const body: CreditsResponse = { ok: true, credits: [...byReference.values()] };
    return Response.json(body);
  } catch (error) {
    return jsonError(error);
  }
}
