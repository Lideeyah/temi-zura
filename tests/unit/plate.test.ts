import { describe, expect, it } from "vitest";
import { keccak256 } from "@/lib/hashing";
import { CONFUSION_SETS, equivalentReadings, extractCandidates, matchesAsset, normaliseSerial, serialAssetId } from "@/lib/plate";

describe("plate reader", () => {
  it("normalises each confusion set to one character", () => {
    expect(normaliseSerial("0ODQ")).toBe("0000");
    expect(normaliseSerial("1ILT")).toBe("1111");
    expect(normaliseSerial("5S")).toBe("55");
    for (const set of CONFUSION_SETS) {
      const canonical = normaliseSerial(set[0]);
      for (const ch of set) expect(normaliseSerial(ch)).toBe(canonical);
    }
  });

  it("strips separators and case", () => {
    expect(normaliseSerial("sm5k-2407 0051")).toBe(normaliseSerial("SM5K24070051"));
  });

  it("a misread plate still hashes to the registered machine", () => {
    const registered = serialAssetId("SM5K24070051");
    expect(registered).toBe(keccak256(normaliseSerial("SM5K24070051")));
    for (const misread of ["SM5K2407OO51", "5M5K24O7D051", "SMSK2407Q05I", "SM5K-2407-0O5L"]) {
      expect(matchesAsset(misread, registered)).toBe(true);
    }
  });

  it("a non-matching machine does not hash to the registered assetId", () => {
    const registered = serialAssetId("SM5K24070051");
    for (const other of ["SM5K24070052", "SM5K2407005", "SM6K24070051", "JK8700D21453"]) {
      expect(matchesAsset(other, registered)).toBe(false);
    }
  });

  it("counts the plate readings that collapse to one identity", () => {
    expect(equivalentReadings("AB")).toBe(1);
    expect(equivalentReadings("0")).toBe(4);
    expect(equivalentReadings("05")).toBe(8);
  });

  it("ranks the token after a serial label first", () => {
    const text = "SUMEC FIRMAN\nMODEL SPG6500E2 RATED 5KVA\nSERIAL NO. SM5K-2407-OO51\nMADE IN CHINA";
    const candidates = extractCandidates(text);
    expect(candidates[0].token).toBe("SM5K2407OO51");
    expect(candidates[0].reason).toBe("follows a serial label");
    expect(candidates.some((c) => c.token === "SPG6500E2")).toBe(true);
  });
});
