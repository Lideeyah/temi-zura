/** Shapes the rail routes return to the browser. */

export interface AccountResponse {
  ok: true;
  status: "pending" | "assigned";
  customerCode: string;
  accountNumber?: string;
  bankName?: string;
  accountName?: string;
}

export interface CreditView {
  reference: string;
  amount: number;
  paidAt: string;
  source: "webhook" | "transaction";
}

export interface CreditsResponse {
  ok: true;
  credits: CreditView[];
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
