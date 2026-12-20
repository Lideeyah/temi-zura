/** Shapes the rail routes return to the browser. */

/** An account number Paystack issued for one deposit of one amount. It expires. */
export interface DepositAccountResponse {
  ok: true;
  reference: string;
  /** Exact amount to send, kobo. */
  amount: number;
  accountNumber: string;
  accountName: string;
  bankName: string;
  expiresAt: string;
}

export interface DepositStatusResponse {
  ok: true;
  reference: string;
  state: "waiting" | "paid" | "failed";
  /** Amount Paystack received, kobo, once paid. */
  amount?: number;
  paidAt?: string;
  /** Which source confirmed it: the signed webhook, or a read-back from Paystack. */
  confirmedBy?: "webhook" | "paystack";
  paystackStatus?: string;
}

export type WithdrawResponse =
  | { ok: true; mode: "bank"; reference: string; transferStatus: string }
  | { ok: true; mode: "in-app"; reason: string };

export interface RailErrorResponse {
  ok: false;
  error: string;
  message: string;
}

/** Common Nigerian banks with their Paystack bank codes. */
export const NG_BANKS: readonly { code: string; name: string }[] = [
  { code: "044", name: "Access Bank" },
  { code: "011", name: "First Bank of Nigeria" },
  { code: "058", name: "Guaranty Trust Bank" },
  { code: "50211", name: "Kuda Bank" },
  { code: "50515", name: "Moniepoint MFB" },
  { code: "999992", name: "OPay" },
  { code: "033", name: "United Bank For Africa" },
  { code: "035", name: "Wema Bank" },
  { code: "057", name: "Zenith Bank" },
];

/** Nigerian bank account numbers (NUBAN) are exactly 10 digits. */
export const NUBAN_LENGTH = 10;
