import { describe, expect, it } from "vitest";
import {
  hmacSha512Hex,
  keccak256,
  machineryAssetId,
  propertyAssetId,
  sha256Hex,
  timingSafeEqualHex,
} from "@/lib/hashing";

describe("keccak256", () => {
  it("matches the published empty-input vector", () => {
    expect(keccak256("")).toBe("0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470");
  });

  it("matches the published 'abc' vector", () => {
    expect(keccak256("abc")).toBe("0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45");
  });

  it("handles input longer than one 136-byte block", () => {
    const long = "a".repeat(200);
    expect(keccak256(long)).toMatch(/^0x[0-9a-f]{64}$/);
    expect(keccak256(long)).not.toBe(keccak256("a".repeat(199)));
  });

  it("handles input of exactly one block", () => {
    expect(keccak256("x".repeat(136))).toMatch(/^0x[0-9a-f]{64}$/);
    expect(keccak256("x".repeat(135))).toMatch(/^0x[0-9a-f]{64}$/);
  });
});

describe("asset identity", () => {
  it("machinery identity is keccak256 of the serial", () => {
    expect(machineryAssetId("SM5K24070051")).toBe(keccak256("SM5K24070051"));
  });

  it("property identity binds the cell and the meter together", () => {
    const cell = "8a754e64992ffff";
    expect(propertyAssetId(cell, "04512345678")).toBe(keccak256(`${cell}04512345678`));
    expect(propertyAssetId(cell, "04512345678")).not.toBe(propertyAssetId(cell, "04512345679"));
    expect(propertyAssetId(cell, "04512345678")).not.toBe(propertyAssetId("8a754e649927fff", "04512345678"));
  });
});

describe("web crypto helpers", () => {
  it("sha256 matches the published 'abc' vector", async () => {
    expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("hmac-sha512 matches RFC 4231 test case 2", async () => {
    expect(await hmacSha512Hex("Jefe", "what do ya want for nothing?")).toBe(
      "164b7a7bfcf819e2e395fbe73b56e0a387bd64222e831fd610270cd7ea2505549758bf75c05a994a6d034f65f8f0e6fdcaeab1a34d4a6b4b636e070a38bce737",
    );
  });

  it("compares hex in constant time and catches any difference", () => {
    expect(timingSafeEqualHex("abcd", "ABCD")).toBe(true);
    expect(timingSafeEqualHex("abcd", "abce")).toBe(false);
    expect(timingSafeEqualHex("abcd", "abcd00")).toBe(false);
  });
});
