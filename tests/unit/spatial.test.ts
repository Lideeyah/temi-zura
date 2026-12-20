import { describe, expect, it } from "vitest";
import { cellAreaM2, cellForFix, checkFix, neighbours, shopAssetId, spatialLock, validateMeterNumber, bestFix } from "@/lib/spatial";
import { getResolution } from "h3-js";

const BALOGUN = { lat: 6.4541, lng: 3.3947 };

describe("spatial lock", () => {
  const registered = cellForFix(BALOGUN);

  it("resolves to a resolution-10 cell of about 12,291 m²", () => {
    expect(getResolution(registered)).toBe(10);
    expect(Math.round(cellAreaM2(registered))).toBe(12_291);
  });

  it("an exact cell match passes", () => {
    expect(spatialLock(registered, cellForFix(BALOGUN))).toEqual({ ok: true, cell: registered });
  });

  it("all six neighbouring res-10 cells fail", () => {
    const ring = neighbours(registered);
    expect(ring).toHaveLength(6);
    for (const cell of ring) {
      const result = spatialLock(registered, cell);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toBe(`SpatialLockFailed(${registered}, ${cell})`);
    }
  });

  it("a fix worse than ±100 m is refused by name and number", () => {
    expect(checkFix({ ...BALOGUN, accuracy: 100 })).toEqual({ ok: true });
    expect(checkFix({ ...BALOGUN, accuracy: 412.4 })).toEqual({ ok: false, error: "LocationFixTooCoarse(±412 m, ±100 m)" });
    expect(checkFix({ ...BALOGUN, accuracy: 100.6 }).ok).toBe(false);
  });

  it("keeps the best reading while watching", () => {
    let best = bestFix(null, { ...BALOGUN, accuracy: 1200 });
    best = bestFix(best, { ...BALOGUN, accuracy: 35 });
    best = bestFix(best, { ...BALOGUN, accuracy: 80 });
    expect(best.accuracy).toBe(35);
  });

  it("the cell alone or the meter alone cannot re-register the shop", () => {
    const id = shopAssetId(registered, "04512345678");
    expect(shopAssetId(registered, "04512345679")).not.toBe(id);
    expect(shopAssetId(neighbours(registered)[0], "04512345678")).not.toBe(id);
  });

  it("validates prepaid meter numbers", () => {
    expect(validateMeterNumber("0451 2345 678")).toEqual({ ok: true, meter: "04512345678" });
    expect(validateMeterNumber("045123").ok).toBe(false);
  });
});
