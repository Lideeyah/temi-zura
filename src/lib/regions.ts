/**
 * Jurisdictions. National number length is exact everywhere: a validator that
 * accepts a digit too many accepts a number that does not exist.
 */

import type { CurrencyCode } from "./format";

export type JurisdictionCode = "NG" | "GH" | "KE" | "GLOBAL";

export interface Jurisdiction {
  code: JurisdictionCode;
  name: string;
  dialCode: string;
  /** Exact digits after the dial code. */
  nationalLength: number;
  currency: CurrencyCode;
  status: "pilot" | "configured";
  example: string;
}

export const JURISDICTIONS: readonly Jurisdiction[] = [
  { code: "NG", name: "Nigeria", dialCode: "+234", nationalLength: 10, currency: "NGN", status: "pilot", example: "803 123 4567" },
  { code: "GH", name: "Ghana", dialCode: "+233", nationalLength: 9, currency: "GHS", status: "configured", example: "24 123 4567" },
  { code: "KE", name: "Kenya", dialCode: "+254", nationalLength: 9, currency: "KES", status: "configured", example: "712 345 678" },
  { code: "GLOBAL", name: "Global", dialCode: "+1", nationalLength: 10, currency: "USD", status: "configured", example: "415 555 0132" },
];

export const NOT_PILOTED_BADGE = "configured, not yet piloted";

export function jurisdiction(code: JurisdictionCode): Jurisdiction {
  const found = JURISDICTIONS.find((j) => j.code === code);
  if (!found) throw new Error(`Unknown jurisdiction ${code}`);
  return found;
}

export type PhoneResult =
  | { ok: true; e164: string; national: string }
  | { ok: false; error: string; hint?: string };

/** Validate a national number typed after the dial code. Spaces and dashes are ignored; nothing else is. */
export function validateNationalNumber(code: JurisdictionCode, input: string): PhoneResult {
  const j = jurisdiction(code);
  const digits = input.replace(/[\s-]/g, "");
  if (!/^\d+$/.test(digits)) {
    return { ok: false, error: "NationalNumberNotNumeric", hint: "Use digits only." };
  }
  if (digits.length !== j.nationalLength) {
    return {
      ok: false,
      error: `NationalNumberLength(${digits.length}, ${j.nationalLength})`,
      hint:
        digits.startsWith("0") && digits.length === j.nationalLength + 1
          ? `Drop the leading 0 after ${j.dialCode}.`
          : `${j.name} numbers have exactly ${j.nationalLength} digits after ${j.dialCode}.`,
    };
  }
  return { ok: true, national: digits, e164: `${j.dialCode}${digits}` };
}
