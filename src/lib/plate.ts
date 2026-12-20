/**
 * Serial plate reading. Stamped and moulded plates confuse OCR in predictable
 * ways, so identity is computed over a canonical form in which each confusion
 * set collapses to one character. A plate that reads "SM5K2407OO51" one day and
 * "SM5K24070051" the next is the same machine.
 */

import { machineryAssetId } from "./hashing";

/** Characters OCR swaps on stamped plates. The first of each set is canonical. */
export const CONFUSION_SETS: readonly (readonly string[])[] = [
  ["0", "O", "D", "Q"],
  ["1", "I", "L", "T"],
  ["5", "S"],
];

const CANONICAL = new Map<string, string>();
for (const set of CONFUSION_SETS) for (const ch of set) CANONICAL.set(ch, set[0]);

/** Uppercase, strip separators, collapse every confusion set to its canonical character. */
export function normaliseSerial(serial: string): string {
  let out = "";
  for (const ch of serial.toUpperCase().replace(/[^A-Z0-9]/g, "")) out += CANONICAL.get(ch) ?? ch;
  return out;
}

/** Uppercase and strip separators, keeping the characters as read. */
export function cleanSerial(serial: string): string {
  return serial.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** How many distinct plate readings collapse to the same identity as this serial. */
export function equivalentReadings(serial: string): number {
  let count = 1;
  for (const ch of cleanSerial(serial)) {
    const set = CONFUSION_SETS.find((s) => s.includes(ch));
    if (set) count *= set.length;
  }
  return count;
}

export function serialAssetId(serial: string): `0x${string}` {
  return machineryAssetId(normaliseSerial(serial));
}

export function matchesAsset(serial: string, assetId: string): boolean {
  return serialAssetId(serial) === assetId;
}

export interface SerialCandidate {
  /** As read, separators removed. */
  token: string;
  normalised: string;
  score: number;
  /** Why it ranks where it does. */
  reason: string;
}

const LABEL_WORDS = new Set(["SERIAL", "SERIALNO", "SN", "S/N", "NO", "NUMBER", "SER"]);
const NOISE_WORDS = new Set([
  "MODEL", "MADE", "CHINA", "NIGERIA", "RATED", "OUTPUT", "VOLTAGE", "POWER", "PHASE", "WEIGHT",
  "GENERATOR", "GENERATING", "SET", "MACHINE", "INDUSTRIAL", "SEWING", "COMPRESSOR", "FREQUENCY",
]);

/**
 * Turn raw OCR text into ranked serial candidates. Tokens that follow a serial
 * label rank first; then tokens with the most digits.
 */
export function extractCandidates(ocrText: string): SerialCandidate[] {
  const lines = ocrText.toUpperCase().split(/\r?\n/);
  const found = new Map<string, SerialCandidate>();

  for (const line of lines) {
    const rawTokens = line.split(/[\s:;|,]+/).filter(Boolean);
    let afterLabel = false;
    for (let i = 0; i < rawTokens.length; i++) {
      const raw = rawTokens[i];
      const bare = raw.replace(/[^A-Z0-9/]/g, "");
      if (LABEL_WORDS.has(bare) || /^S\/?N\.?$/.test(bare)) {
        afterLabel = true;
        continue;
      }
      const token = cleanSerial(raw);
      if (token.length < 6 || token.length > 20 || NOISE_WORDS.has(token)) {
        continue;
      }
      const digits = (token.match(/[0-9]/g) ?? []).length;
      const confusable = (token.match(/[0OQD1ILT5S]/g) ?? []).length;
      if (digits + confusable < 3) continue;
      let score = digits * 2 + Math.min(token.length, 14);
      let reason = `${digits} digits`;
      if (afterLabel) {
        score += 40;
        reason = "follows a serial label";
      }
      const existing = found.get(token);
      if (!existing || existing.score < score) {
        found.set(token, { token, normalised: normaliseSerial(token), score, reason });
      }
      afterLabel = false;
    }
  }

  return [...found.values()].sort((a, b) => b.score - a.score).slice(0, 6);
}
