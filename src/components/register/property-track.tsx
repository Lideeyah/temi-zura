"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CheckCircle2, Crosshair, Loader2 } from "lucide-react";
import { H3_RESOLUTION, MAX_FIX_ACCURACY_M } from "@/lib/constants";
import type { DemoState, Merchant } from "@/lib/demo/seed";
import { actions } from "@/lib/demo/store";
import { parseMoneyInput } from "@/lib/format";
import { bestFix, cellAreaM2, cellForFix, checkFix, shopAssetId, validateMeterNumber, type Fix } from "@/lib/spatial";
import { Badge, Button, Money } from "../ui";

/** Stop watching once a fix is this good, or after this long. */
const GOOD_ENOUGH_M = 15;
const WATCH_MS = 20_000;

export function useBestFix() {
  const [best, setBest] = useState<Fix | null>(null);
  const [readings, setReadings] = useState(0);
  const [watching, setWatching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const watchId = useRef<number | null>(null);
  const timer = useRef<number | null>(null);

  function stop() {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    if (timer.current !== null) window.clearTimeout(timer.current);
    watchId.current = null;
    timer.current = null;
    setWatching(false);
  }

  function start() {
    stop();
    setBest(null);
    setReadings(0);
    setError(null);
    if (!("geolocation" in navigator)) {
      setError("LocationUnavailable · this browser has no geolocation.");
      return;
    }
    setWatching(true);
    // Watch rather than ask once: a laptop infers position from wifi and the first reading is often coarse.
    watchId.current = navigator.geolocation.watchPosition(
      (position) => {
        const next: Fix = { lat: position.coords.latitude, lng: position.coords.longitude, accuracy: position.coords.accuracy };
        setReadings((n) => n + 1);
        setBest((current) => {
          const kept = bestFix(current, next);
          if (kept.accuracy <= GOOD_ENOUGH_M) window.setTimeout(stop, 0);
          return kept;
        });
      },
      (err) => {
        setError(err.code === err.PERMISSION_DENIED ? "LocationPermissionDenied · allow location for this site and try again." : `LocationUnavailable · ${err.message}`);
        stop();
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: WATCH_MS },
    );
    timer.current = window.setTimeout(stop, WATCH_MS);
  }

  useEffect(() => stop, []);

  return { best, readings, watching, error, start, stop };
}

export function FixReadout({ fix, readings, watching }: { fix: Fix | null; readings: number; watching: boolean }) {
  if (!fix) {
    return watching ? (
      <p className="flex items-center gap-2 text-sm text-steel" role="status">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Waiting for the first reading…
      </p>
    ) : null;
  }
  const check = checkFix(fix);
  const cell = cellForFix(fix);
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-control border border-hairline bg-paper p-3 text-xs" data-testid="fix-readout">
      <dt className="text-muted">Best fix</dt>
      <dd className={`num ${check.ok ? "text-moss" : "text-rust"}`}>
        ±{Math.round(fix.accuracy)} m · {readings} {readings === 1 ? "reading" : "readings"}
        {watching ? " · still watching" : ""}
      </dd>
      <dt className="text-muted">Coordinates</dt>
      <dd className="num">
        {fix.lat.toFixed(6)}, {fix.lng.toFixed(6)}
      </dd>
      <dt className="text-muted">H3 cell · res {H3_RESOLUTION}</dt>
      <dd className="num">{cell}</dd>
      <dt className="text-muted">Cell area</dt>
      <dd>
        <span className="num">{Math.round(cellAreaM2(cell)).toLocaleString("en-US")} m²</span>, roughly 138 to 150 m across. This
        is a cell, not a tolerance radius: standing in a neighbouring cell fails.
      </dd>
    </dl>
  );
}

export function PropertyTrack({ demo, merchant }: { demo: DemoState; merchant: Merchant }) {
  const meterId = useId();
  const valueId = useId();
  const labelId = useId();
  const [label, setLabel] = useState(`Shop, ${merchant.market}`);
  const [meter, setMeter] = useState("");
  const [valueText, setValueText] = useState("2,000,000");
  const [error, setError] = useState<string | null>(null);
  const [registered, setRegistered] = useState<string | null>(null);
  const { best, readings, watching, error: geoError, start, stop } = useBestFix();

  const meterCheck = validateMeterNumber(meter);
  const value = parseMoneyInput(valueText);

  function register() {
    setError(null);
    if (!best) return;
    const fixCheck = checkFix(best);
    if (!fixCheck.ok) {
      setError(fixCheck.error);
      return;
    }
    if (!meterCheck.ok) {
      setError(meterCheck.error);
      return;
    }
    if (value === null || value <= 0) {
      setError("InvalidDeclaredValue · enter the shop's value in naira.");
      return;
    }
    stop();
    const cell = cellForFix(best);
    const assetId = shopAssetId(cell, meterCheck.meter);
    const owner = Object.values(demo.merchants).find((m) => m.book.assets.some((a) => a.assetId === assetId));
    if (owner) {
      setError(`AssetAlreadyRegistered(${assetId.slice(0, 10)}…, ${owner.name})`);
      return;
    }
    actions.registerAsset(
      merchant.id,
      {
        assetId,
        track: "property",
        label: label.trim() || "Shop",
        declaredValue: value,
        registeredAt: new Date().toISOString(),
        h3Index: cell,
        meterNumber: meterCheck.meter,
        fixAccuracy: Math.round(best.accuracy),
      },
      `H3 ${cell} ‖ meter ${meterCheck.meter} · fix ±${Math.round(best.accuracy)} m`,
    );
    setRegistered(assetId);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <div className="space-y-4">
        <p className="text-sm leading-6 text-muted">
          A shop is bound to the ground and to its prepaid meter together: assetId = keccak256(h3Index ‖ meterNumber). The
          cell alone or the meter alone cannot re-register it.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={start} disabled={watching} data-testid="locate-shop">
            {watching ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Crosshair className="size-4" aria-hidden />}
            {watching ? "Watching position…" : best ? "Locate again" : "Locate the shop"}
          </Button>
          {watching ? (
            <Button variant="secondary" onClick={stop}>
              Use best so far
            </Button>
          ) : null}
          <Badge tone="ochre">Fix must be ±{MAX_FIX_ACCURACY_M} m or better</Badge>
        </div>
        {geoError ? (
          <p className="num text-sm text-rust" role="alert">
            {geoError}
          </p>
        ) : null}
        <FixReadout fix={best} readings={readings} watching={watching} />
        {best && !checkFix(best).ok ? (
          <p className="num text-sm text-rust" role="alert" data-testid="fix-refused">
            {(checkFix(best) as { error: string }).error}
          </p>
        ) : null}
      </div>

      <div className="space-y-4">
        <div>
          <label htmlFor={labelId} className="text-sm font-medium">
            Shop
          </label>
          <input
            id={labelId}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            autoComplete="off"
            className="mt-2 h-11 w-full rounded-control border border-hairline bg-paper px-3 text-sm"
          />
        </div>
        <div>
          <label htmlFor={meterId} className="text-sm font-medium">
            Prepaid meter number
          </label>
          <input
            id={meterId}
            inputMode="numeric"
            autoComplete="off"
            value={meter}
            onChange={(e) => setMeter(e.target.value)}
            placeholder="0451 2345 678"
            aria-invalid={meter.length > 0 && !meterCheck.ok}
            data-testid="meter-number"
            className="num mt-2 h-11 w-full rounded-control border border-hairline bg-paper px-3 text-sm"
          />
          {meter.length > 0 && !meterCheck.ok ? <p className="num mt-1.5 text-xs text-rust">{meterCheck.error}</p> : null}
        </div>
        <div>
          <label htmlFor={valueId} className="text-sm font-medium">
            Value
          </label>
          <div className="mt-2 flex items-center rounded-control border border-hairline bg-paper focus-within:border-ink">
            <span className="num pl-3 text-muted" aria-hidden>
              ₦
            </span>
            <input
              id={valueId}
              inputMode="decimal"
              autoComplete="off"
              value={valueText}
              onChange={(e) => setValueText(e.target.value)}
              className="num h-11 w-full bg-transparent px-2 outline-none"
            />
          </div>
        </div>
        {error ? (
          <p className="num text-sm text-rust" role="alert" data-testid="property-error">
            {error}
          </p>
        ) : null}
        <Button className="w-full" disabled={!best || !meterCheck.ok} onClick={register} data-testid="property-register">
          Register to {merchant.name}
        </Button>
        {registered ? (
          <p className="flex items-start gap-2 text-sm text-moss" role="status" data-testid="property-registered">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Shop registered{value ? <> at <Money kobo={value} /></> : null}. <span className="num break-all">{registered}</span>
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
