/**
 * The one money formatter. Every monetary figure in the product goes through
 * formatMoney. Amounts arrive as integer minor units (kobo for naira) and are
 * turned into text with integer arithmetic only.
 */

import { BPS_DENOMINATOR, KOBO_PER_NAIRA } from "./constants";

export type CurrencyCode = "NGN" | "GHS" | "KES" | "USD";

const SYMBOLS: Record<CurrencyCode, string> = {
  NGN: "₦",
  GHS: "GH₵",
  KES: "KSh ",
  USD: "$",
};

const MINOR_PER_MAJOR = 100;

/** Naira and shillings read wrong with minor units, so they show whole units by default. */
const WHOLE_BY_DEFAULT: Record<CurrencyCode, boolean> = { NGN: true, KES: true, GHS: false, USD: false };

export interface MoneyFormatOptions {
  currency?: CurrencyCode;
  /**
   * "auto" shows minor units only when they are non-zero, "always" always shows
   * two decimals, "never" rounds half-up to whole units. Defaults to "never" for
   * NGN and KES, "auto" otherwise. Display only: never parse a rounded figure back.
   */
  decimals?: "auto" | "always" | "never";
  /** Prefix positive amounts with +. */
  signed?: boolean;
}

function group(digits: string): string {
  let out = "";
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ",";
    out += digits[i];
  }
  return out;
}

/** Format an integer amount of minor units for display, e.g. 350000000 kobo -> "₦3,500,000". */
export function formatMoney(minor: number, options: MoneyFormatOptions = {}): string {
  if (!Number.isSafeInteger(minor)) {
    throw new TypeError(`formatMoney expects integer minor units, got ${minor}`);
  }
  const { currency = "NGN", signed = false } = options;
  const decimals = options.decimals ?? (WHOLE_BY_DEFAULT[currency] ? "never" : "auto");
  const negative = minor < 0;
  const abs = Math.abs(minor);
  let major = Math.floor(abs / MINOR_PER_MAJOR);
  const cents = abs - major * MINOR_PER_MAJOR;
  if (decimals === "never" && cents >= MINOR_PER_MAJOR / 2) major += 1;
  const showCents = decimals === "always" || (decimals === "auto" && cents !== 0);
  const body = `${group(String(major))}${showCents ? `.${String(cents).padStart(2, "0")}` : ""}`;
  const isZero = major === 0 && (!showCents || cents === 0);
  const sign = negative && !isZero ? "−" : signed && minor > 0 ? "+" : "";
  return `${sign}${SYMBOLS[currency]}${body}`;
}

/**
 * Exact, unrounded and without a symbol: "595000" or "4575.50". Use this for
 * anything that will be parsed back into an amount, such as prefilling an input.
 */
export function formatMoneyExact(minor: number): string {
  if (!Number.isSafeInteger(minor)) throw new TypeError(`formatMoneyExact expects integer minor units, got ${minor}`);
  const abs = Math.abs(minor);
  const major = Math.floor(abs / MINOR_PER_MAJOR);
  const cents = abs - major * MINOR_PER_MAJOR;
  return `${minor < 0 ? "-" : ""}${major}${cents ? `.${String(cents).padStart(2, "0")}` : ""}`;
}

/** Whole naira to kobo. */
export function nairaToKobo(naira: number): number {
  if (!Number.isSafeInteger(naira)) throw new TypeError(`nairaToKobo expects whole naira, got ${naira}`);
  return naira * KOBO_PER_NAIRA;
}

/**
 * Parse what a person typed ("12,500", "₦12,500.50") into kobo without floating
 * point. Returns null for anything that is not a clean amount.
 */
export function parseMoneyInput(text: string): number | null {
  const cleaned = text.replace(/[₦,\s]/g, "");
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const major = Number(match[1]);
  const minor = match[2] ? Number(match[2].padEnd(2, "0")) : 0;
  const total = major * KOBO_PER_NAIRA + minor;
  return Number.isSafeInteger(total) ? total : null;
}

/** Basis points as a percentage with two decimals: 150 -> "1.50%". */
export function formatBps(bps: number): string {
  if (!Number.isInteger(bps)) throw new TypeError(`formatBps expects integer bps, got ${bps}`);
  const whole = Math.floor(Math.abs(bps) / 100);
  const frac = Math.abs(bps) % 100;
  return `${bps < 0 ? "−" : ""}${whole}.${String(frac).padStart(2, "0")}%`;
}

/** Basis points as a whole percentage when exact: 8500 -> "85%". */
export function formatBpsShort(bps: number): string {
  return bps % 100 === 0 ? `${bps / 100}%` : formatBps(bps);
}

/** Share of a pool in basis points, for display only. */
export function shareBps(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Number((BigInt(part) * BigInt(BPS_DENOMINATOR)) / BigInt(whole));
}

/** ISO timestamp to "2026-12-20 14:03:22" in local time, for ledgers. */
export function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
