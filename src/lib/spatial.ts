/**
 * Spatial lock for commercial property. A GPS fix resolves to an H3
 * resolution-10 cell. A res-10 cell is about 12,291 m², roughly 138 to 150 m
 * across. It is not a tolerance radius: a neighbouring cell fails.
 */

import { cellArea, cellToLatLng, greatCircleDistance, gridDisk, latLngToCell } from "h3-js";
import { H3_RESOLUTION, MAX_FIX_ACCURACY_M } from "./constants";
import { propertyAssetId } from "./hashing";

export interface Fix {
  lat: number;
  lng: number;
  /** Reported accuracy radius, metres. */
  accuracy: number;
}

export function cellForFix(fix: Pick<Fix, "lat" | "lng">): string {
  return latLngToCell(fix.lat, fix.lng, H3_RESOLUTION);
}

export type FixCheck = { ok: true } | { ok: false; error: string };

/** A fix worse than ±100 m is refused by name and number. */
export function checkFix(fix: Fix): FixCheck {
  const rounded = Math.round(fix.accuracy);
  if (!Number.isFinite(fix.accuracy) || fix.accuracy > MAX_FIX_ACCURACY_M) {
    return { ok: false, error: `LocationFixTooCoarse(±${rounded} m, ±${MAX_FIX_ACCURACY_M} m)` };
  }
  return { ok: true };
}

export type LockResult = { ok: true; cell: string } | { ok: false; error: string };

/** The observed cell must equal the registered cell exactly. */
export function spatialLock(registeredCell: string, observedCell: string): LockResult {
  if (registeredCell === observedCell) return { ok: true, cell: observedCell };
  return { ok: false, error: `SpatialLockFailed(${registeredCell}, ${observedCell})` };
}

/** The six cells that touch this one. */
export function neighbours(cell: string): string[] {
  return gridDisk(cell, 1).filter((c) => c !== cell);
}

export function cellAreaM2(cell: string): number {
  return cellArea(cell, "m2");
}

export function shopAssetId(cell: string, meterNumber: string): `0x${string}` {
  return propertyAssetId(cell, meterNumber.replace(/\s/g, ""));
}

/** Keep the most accurate of two readings. */
export function bestFix(current: Fix | null, next: Fix): Fix {
  if (!current || next.accuracy < current.accuracy) return next;
  return current;
}

/** Prepaid meter numbers in Nigeria are 11 or 13 digits. */
export function validateMeterNumber(input: string): { ok: true; meter: string } | { ok: false; error: string } {
  const meter = input.replace(/[\s-]/g, "");
  if (!/^\d+$/.test(meter)) return { ok: false, error: "MeterNumberNotNumeric" };
  if (meter.length !== 11 && meter.length !== 13) return { ok: false, error: `MeterNumberLength(${meter.length}, 11 or 13)` };
  return { ok: true, meter };
}

/** Metres from a fix to the centre of a cell. Reported as metres because stepping into the open is the fix. */
export function metresToCellCentre(fix: Pick<Fix, "lat" | "lng">, cell: string): number {
  const [lat, lng] = cellToLatLng(cell);
  return greatCircleDistance([fix.lat, fix.lng], [lat, lng], "m");
}
