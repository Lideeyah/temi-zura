import { paystack, RailError, jsonError, railConfigured } from "@/lib/rail/server/paystack";
import { NG_BANKS, NUBAN_LENGTH, type WithdrawResponse } from "@/lib/rail/types";

interface Recipient {
  recipient_code: string;
}

interface Transfer {
  reference: string;
  status: string;
  transfer_code: string;
}

/**
 * Attempt a real Paystack transfer to the merchant's bank. When transfers are
 * unavailable on this account the withdrawal is settled in-app instead, and the
 * response says so plainly.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as {
      amount?: number;
      accountNumber?: string;
      bankCode?: string;
      accountName?: string;
      merchantId?: string;
    } | null;
    if (!body || !Number.isSafeInteger(body.amount) || (body.amount ?? 0) <= 0) {
      throw new RailError("InvalidWithdrawalAmount", "Amount must be a positive whole number of kobo.", 400);
    }
    if (!body.accountNumber || !new RegExp(`^\\d{${NUBAN_LENGTH}}$`).test(body.accountNumber)) {
      throw new RailError("InvalidAccountNumber", `Account numbers are exactly ${NUBAN_LENGTH} digits.`, 400);
    }
    if (!NG_BANKS.some((b) => b.code === body.bankCode)) {
      throw new RailError("InvalidBank", "Choose a bank from the list.", 400);
    }

    if (!railConfigured()) {
      const result: WithdrawResponse = { ok: true, mode: "in-app", reason: "Payments rail not configured on this deployment" };
      return Response.json(result);
    }

    try {
      const recipient = await paystack<Recipient>("/transferrecipient", {
        method: "POST",
        body: {
          type: "nuban",
          name: body.accountName || "Tèmi merchant",
          account_number: body.accountNumber,
          bank_code: body.bankCode,
          currency: "NGN",
        },
      });
      const reference = `temi_wd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const transfer = await paystack<Transfer>("/transfer", {
        method: "POST",
        body: {
          source: "balance",
          amount: body.amount,
          recipient: recipient.recipient_code,
          reference,
          reason: "Tèmi Tier 1 withdrawal",
        },
      });
      const result: WithdrawResponse = { ok: true, mode: "bank", reference: transfer.reference ?? reference, transferStatus: transfer.status };
      return Response.json(result);
    } catch (error) {
      const reason = error instanceof RailError ? `Transfers API unavailable: ${error.message}` : "Transfers API unavailable";
      const result: WithdrawResponse = { ok: true, mode: "in-app", reason };
      return Response.json(result);
    }
  } catch (error) {
    return jsonError(error);
  }
}
