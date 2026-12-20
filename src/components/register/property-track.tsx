"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Crosshair, Loader2 } from "lucide-react";
import { H3_RESOLUTION, MAX_FIX_ACCURACY_M } from "@/lib/constants";
import type { DemoState, Merchant } from "@/lib/demo/seed";
import { actions } from "@/lib/demo/store";
import { formatMoney, parseMoneyInput } from "@/lib/format";
import { bestFix, cellAreaM2, cellForFix, checkFix, metresToCellCentre, shopAssetId, validateMeterNumber, type Fix } from "@/lib/spatial";
import { Badge, Button, cx, Field, ICON, Notice, TextInput } from "../ui/primitives";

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

/**
 * GPS accuracy and H3 containment as a measurement, in the notice idiom: moss
 * when the fix is usable (and, given a registered cell, inside it), ochre when
 * the fix is too weak or outside. Reported in metres, never a percentage.
 */
export function FixReadout({
  fix,
  readings,
  watching,
  registeredCell,
}: {
  fix: Fix | null;
  readings: number;
  watching: boolean;
  registeredCell?: string;
}) {
  if (!fix) {
    return watching ? (
      <Notice tone="steel" icon={<Loader2 {...ICON} className="animate-spin" aria-hidden />} title="Waiting for the first reading." role="status" />
    ) : null;
  }
  const check = checkFix(fix);
  const cell = cellForFix(fix);
  const inside = registeredCell ? cell === registeredCell : true;
  const good = check.ok && inside;
  const tone = good ? "moss" : "ochre";
  const title = !check.ok
    ? `Fix ±${Math.round(fix.accuracy)} m is too weak · needs ±${MAX_FIX_ACCURACY_M} m. Step into the open.`
    : registeredCell && !inside
      ? `${Math.round(metresToCellCentre(fix, registeredCell))} m from the centre of your registered cell`
      : registeredCell
        ? "Inside your registered cell"
        : `Fix ±${Math.round(fix.accuracy)} m · usable`;
  return (
    <div
      className={cx("enter rounded-r-control border-l-2 px-3.5 py-3", good ? "border-l-moss bg-moss/6" : "border-l-ochre bg-ochre/6")}
      data-testid="fix-readout"
    >
      <p className={cx("tabular text-[12px] font-medium", good ? "text-moss" : "text-ochre")}>{title}</p>
      <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        <Readout label="Accuracy" value={`±${Math.round(fix.accuracy)} m`} ok={check.ok} tone={tone} />
        <Readout label="Readings" value={`${readings}${watching ? " · watching" : ""}`} />
        <Readout label={`H3 cell · res ${H3_RESOLUTION}`} value={cell} ok={registeredCell ? inside : undefined} tone={tone} />
        <Readout label="Cell area" value={`${Math.round(cellAreaM2(cell)).toLocaleString("en-US")} m²`} />
      </div>
      <p className="mt-2 text-[11px] leading-snug text-slate-strong">
        <span className="tabular">
          {fix.lat.toFixed(6)}, {fix.lng.toFixed(6)}
        </span>
        . A res-{H3_RESOLUTION} cell is roughly 138 to 150 m across. It is a cell, not a tolerance radius: standing in a
        neighbouring cell fails.
      </p>
    </div>
  );
}

function Readout({ label, value, ok, tone }: { label: string; value: string; ok?: boolean; tone?: "moss" | "ochre" }) {
  return (
    <div className="min-w-0">
      <p className="eyebrow">{label}</p>
      <p className={cx("tabular mt-0.5 truncate text-[11.5px]", ok === undefined ? "text-ink" : ok ? "text-moss" : tone === "moss" ? "text-moss" : "text-ochre")}>
        {value}
      </p>
    </div>
  );
}

export function PropertyTrack({ demo, merchant }: { demo: DemoState; merchant: Merchant }) {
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
    <div className="space-y-6">
      <div className="space-y-4">
        <p className="text-[13px] leading-relaxed text-slate-strong">
          A shop is bound to the ground and to its prepaid meter together:{" "}
          <span className="tabular text-ink">assetId = keccak256(h3Index ‖ meterNumber)</span>. The cell alone or the meter
          alone cannot re-register it.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={start} loading={watching} data-testid="locate-shop">
            {watching ? null : <Crosshair {...ICON} aria-hidden />}
            {watching ? "Watching position" : best ? "Locate again" : "Locate the shop"}
          </Button>
          {watching ? (
            <Button variant="outline" onClick={stop}>
              Use best so far
            </Button>
          ) : null}
          <Badge tone="ochre">Fix ±{MAX_FIX_ACCURACY_M} m or better</Badge>
        </div>
        {geoError ? <Notice tone="rust" title={geoError} role="alert" /> : null}
        <FixReadout fix={best} readings={readings} watching={watching} />
        {best && !checkFix(best).ok ? (
          <Notice tone="rust" title={<span data-testid="fix-refused">{(checkFix(best) as { error: string }).error}</span>} role="alert" />
        ) : null}
      </div>

      <div className="space-y-4 border-t border-hairline pt-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Shop">
            <TextInput value={label} onChange={(e) => setLabel(e.target.value)} autoComplete="off" className="font-sans" />
          </Field>
          <Field label="Value" suffix={value ? formatMoney(value) : "naira"}>
            <TextInput inputMode="decimal" autoComplete="off" value={valueText} onChange={(e) => setValueText(e.target.value)} />
          </Field>
        </div>
        <Field
          label="Prepaid meter number"
          suffix="11 or 13 digits"
          error={meter.length > 0 && !meterCheck.ok ? meterCheck.error : null}
        >
          <TextInput
            inputMode="numeric"
            autoComplete="off"
            value={meter}
            onChange={(e) => setMeter(e.target.value)}
            placeholder="0451 2345 678"
            aria-invalid={meter.length > 0 && !meterCheck.ok}
            data-testid="meter-number"
          />
        </Field>
        {error ? <Notice tone="rust" title={<span data-testid="property-error">{error}</span>} role="alert" /> : null}
        <Button
          block
          disabled={!best || !meterCheck.ok}
          disabledReason={!best ? "Locate the shop first." : "Enter the prepaid meter number."}
          onClick={register}
          data-testid="property-register"
        >
          Register to {merchant.name}
        </Button>
        {registered ? (
          <Notice
            tone="moss"
            icon={<CheckCircle2 {...ICON} aria-hidden />}
            title={`Shop registered${value ? ` at ${formatMoney(value)}` : ""}.`}
            role="status"
            data-testid="property-registered"
          >
            <span className="tabular break-all">{registered}</span>
          </Notice>
        ) : null}
      </div>
    </div>
  );
}
