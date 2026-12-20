/**
 * Hashing for Tèmi.
 *
 * keccak256 identifies assets: keccak256(serial) for machinery and
 * keccak256(h3Index ‖ meterNumber) for property. It is implemented here from the
 * Keccak specification (FIPS 202 permutation, original 0x01 padding) because Web
 * Crypto does not offer it. Everything else (SHA-256 digests, HMAC-SHA512 webhook
 * signatures) uses Web Crypto.
 */

const MASK64 = (BigInt(1) << BigInt(64)) - BigInt(1);

const ROUND_CONSTANTS: readonly bigint[] = [
  "0x0000000000000001", "0x0000000000008082", "0x800000000000808a", "0x8000000080008000",
  "0x000000000000808b", "0x0000000080000001", "0x8000000080008081", "0x8000000000008009",
  "0x000000000000008a", "0x0000000000000088", "0x0000000080008009", "0x000000008000000a",
  "0x000000008000808b", "0x800000000000008b", "0x8000000000008089", "0x8000000000008003",
  "0x8000000000008002", "0x8000000000000080", "0x000000000000800a", "0x800000008000000a",
  "0x8000000080008081", "0x8000000000008080", "0x0000000080000001", "0x8000000080008008",
].map((h) => BigInt(h));

/** Rotation offsets indexed by x + 5y. */
const ROTATIONS: readonly number[] = [
  0, 1, 62, 28, 27,
  36, 44, 6, 55, 20,
  3, 10, 43, 25, 39,
  41, 45, 15, 21, 8,
  18, 2, 61, 56, 14,
];

function rotl(value: bigint, shift: number): bigint {
  if (shift === 0) return value;
  const s = BigInt(shift);
  return ((value << s) | (value >> (BigInt(64) - s))) & MASK64;
}

function keccakF1600(state: bigint[]): void {
  const c = new Array<bigint>(5);
  const b = new Array<bigint>(25);
  for (let round = 0; round < 24; round++) {
    // theta
    for (let x = 0; x < 5; x++) {
      c[x] = state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
    }
    for (let x = 0; x < 5; x++) {
      const d = c[(x + 4) % 5] ^ rotl(c[(x + 1) % 5], 1);
      for (let y = 0; y < 25; y += 5) state[x + y] ^= d;
    }
    // rho and pi
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        b[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(state[x + 5 * y], ROTATIONS[x + 5 * y]);
      }
    }
    // chi
    for (let y = 0; y < 25; y += 5) {
      for (let x = 0; x < 5; x++) {
        state[x + y] = b[x + y] ^ (~b[((x + 1) % 5) + y] & MASK64 & b[((x + 2) % 5) + y]);
      }
    }
    // iota
    state[0] ^= ROUND_CONSTANTS[round];
  }
}

const RATE_BYTES = 136; // 1088-bit rate for a 256-bit output

export function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out;
}

/** keccak256 of bytes or a UTF-8 string, as 0x-prefixed lowercase hex. */
export function keccak256(input: Uint8Array | string): `0x${string}` {
  const data = typeof input === "string" ? utf8(input) : input;
  const padded = new Uint8Array((Math.floor(data.length / RATE_BYTES) + 1) * RATE_BYTES);
  padded.set(data);
  padded[data.length] ^= 0x01;
  padded[padded.length - 1] ^= 0x80;

  const state = new Array<bigint>(25).fill(BigInt(0));
  for (let offset = 0; offset < padded.length; offset += RATE_BYTES) {
    for (let lane = 0; lane < RATE_BYTES / 8; lane++) {
      let value = BigInt(0);
      for (let i = 7; i >= 0; i--) value = (value << BigInt(8)) | BigInt(padded[offset + lane * 8 + i]);
      state[lane] ^= value;
    }
    keccakF1600(state);
  }

  const out = new Uint8Array(32);
  for (let lane = 0; lane < 4; lane++) {
    let value = state[lane];
    for (let i = 0; i < 8; i++) {
      out[lane * 8 + i] = Number(value & BigInt(0xff));
      value >>= BigInt(8);
    }
  }
  return `0x${bytesToHex(out)}`;
}

/** SHA-256 via Web Crypto, as lowercase hex. */
export async function sha256Hex(input: Uint8Array | string): Promise<string> {
  const data = typeof input === "string" ? utf8(input) : input;
  const digest = await crypto.subtle.digest("SHA-256", data as BufferSource);
  return bytesToHex(new Uint8Array(digest));
}

/** HMAC-SHA512 via Web Crypto, as lowercase hex. */
export async function hmacSha512Hex(key: string, message: Uint8Array | string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    utf8(key) as BufferSource,
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const data = typeof message === "string" ? utf8(message) : message;
  const signature = await crypto.subtle.sign("HMAC", cryptoKey, data as BufferSource);
  return bytesToHex(new Uint8Array(signature));
}

/** Constant-time comparison of two hex strings. */
export function timingSafeEqualHex(a: string, b: string): boolean {
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  let diff = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i++) {
    diff |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/** assetId for movable machinery: keccak256 of the normalised serial. */
export function machineryAssetId(normalisedSerial: string): `0x${string}` {
  return keccak256(normalisedSerial);
}

/** assetId for commercial property: keccak256(h3Index ‖ meterNumber). */
export function propertyAssetId(h3Index: string, meterNumber: string): `0x${string}` {
  return keccak256(`${h3Index}${meterNumber}`);
}

/** Shorten a hash for display: 0x1234…abcd. */
export function shortHash(hash: string, head = 6, tail = 4): string {
  if (hash.length <= head + tail + 1) return hash;
  return `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}
