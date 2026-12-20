"use client";

import { useId, useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { ASSET_PRESETS } from "@/lib/catalog";
import { FOREIGN_PLATE, SAMPLE_PLATES, type DemoState, type Merchant } from "@/lib/demo/seed";
import { actions } from "@/lib/demo/store";
import { formatMoney, parseMoneyInput } from "@/lib/format";
import { cleanSerial, serialAssetId, type SerialCandidate } from "@/lib/plate";
import { Button, Money } from "../ui";
import { PlateReader } from "./plate-reader";

export function MachineryTrack({ demo, merchant }: { demo: DemoState; merchant: Merchant }) {
  const labelId = useId();
  const valueId = useId();
  const [presetId, setPresetId] = useState(ASSET_PRESETS[0].id);
  const [valueText, setValueText] = useState(formatMoney(ASSET_PRESETS[0].value).replace("₦", ""));
  const [candidate, setCandidate] = useState<SerialCandidate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [registered, setRegistered] = useState<{ assetId: string; label: string } | null>(null);

  const samples = useMemo(
    () => [
      { src: SAMPLE_PLATES.chidi.src, label: SAMPLE_PLATES.chidi.label },
      { src: SAMPLE_PLATES["mama-tunde"].src, label: SAMPLE_PLATES["mama-tunde"].label },
      { src: FOREIGN_PLATE.src, label: FOREIGN_PLATE.label },
    ],
    [],
  );

  const preset = ASSET_PRESETS.find((p) => p.id === presetId)!;
  const value = parseMoneyInput(valueText);
  const assetId = candidate ? serialAssetId(candidate.token) : null;

  function register() {
    setError(null);
    if (!candidate || !assetId) return;
    if (value === null || value <= 0) {
      setError("InvalidDeclaredValue · enter the replacement value in naira.");
      return;
    }
    const owner = Object.values(demo.merchants).find((m) => m.book.assets.some((a) => a.assetId === assetId));
    if (owner) {
      setError(`AssetAlreadyRegistered(${assetId.slice(0, 10)}…, ${owner.name})`);
      return;
    }
    actions.registerAsset(
      merchant.id,
      {
        assetId,
        track: "machinery",
        label: preset.label,
        declaredValue: value,
        registeredAt: new Date().toISOString(),
        serial: cleanSerial(candidate.token),
      },
      `Serial plate read on device · ${candidate.token}`,
    );
    setRegistered({ assetId, label: preset.label });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <PlateReader samples={samples} selected={candidate} onSelect={setCandidate} testIdPrefix="plate" />

      <div className="space-y-4">
        <div>
          <label htmlFor={labelId} className="text-sm font-medium">
            Machine
          </label>
          <select
            id={labelId}
            value={presetId}
            onChange={(e) => {
              const next = ASSET_PRESETS.find((p) => p.id === e.target.value)!;
              setPresetId(next.id);
              setValueText(formatMoney(next.value).replace("₦", ""));
            }}
            className="mt-2 h-11 w-full rounded-control border border-hairline bg-paper px-2 text-sm"
          >
            {ASSET_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={valueId} className="text-sm font-medium">
            Replacement value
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
        <div className="rounded-control border border-hairline bg-paper p-4 text-sm">
          <p className="label">Asset identity</p>
          {assetId ? (
            <p className="num mt-2 text-[13px] leading-5 break-all" data-testid="machinery-asset-id">
              {assetId}
            </p>
          ) : (
            <p className="mt-2 text-muted">Read the plate and choose the serial. Identity is keccak256 of the serial.</p>
          )}
        </div>
        {error ? (
          <p className="num text-sm text-rust" role="alert">
            {error}
          </p>
        ) : null}
        <Button className="w-full" disabled={!assetId} onClick={register} data-testid="machinery-register">
          Register to {merchant.name}
        </Button>
        {registered ? (
          <p className="flex items-start gap-2 text-sm text-moss" role="status" data-testid="machinery-registered">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              {registered.label} registered{value ? <> at <Money kobo={value} /></> : null}.{" "}
              <span className="num break-all">{registered.assetId}</span>
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
