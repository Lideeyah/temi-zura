"use client";

import { useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { ASSET_PRESETS } from "@/lib/catalog";
import { FOREIGN_PLATE, SAMPLE_PLATES, type DemoState, type Merchant } from "@/lib/demo/seed";
import { actions } from "@/lib/demo/store";
import { formatMoney, formatMoneyExact, parseMoneyInput } from "@/lib/format";
import { cleanSerial, serialAssetId, type SerialCandidate } from "@/lib/plate";
import { Button, Field, ICON, Notice, Select, TextInput } from "../ui/primitives";
import { PlateReader } from "./plate-reader";

export function MachineryTrack({ demo, merchant }: { demo: DemoState; merchant: Merchant }) {
  const [presetId, setPresetId] = useState(ASSET_PRESETS[0].id);
  const [valueText, setValueText] = useState(formatMoneyExact(ASSET_PRESETS[0].value));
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
    <div className="space-y-6">
      <PlateReader samples={samples} selected={candidate} onSelect={setCandidate} testIdPrefix="plate" />

      <div className="space-y-4 border-t border-hairline pt-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Machine">
            <Select
              value={presetId}
              onChange={(e) => {
                const next = ASSET_PRESETS.find((p) => p.id === e.target.value)!;
                setPresetId(next.id);
                setValueText(formatMoneyExact(next.value));
              }}
            >
              {ASSET_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Replacement value" suffix={value ? formatMoney(value) : "naira"}>
            <TextInput inputMode="decimal" autoComplete="off" value={valueText} onChange={(e) => setValueText(e.target.value)} />
          </Field>
        </div>
        <div className="rounded-control border border-hairline bg-paper-raised px-3.5 py-3">
          <p className="eyebrow">Asset identity · keccak256 of the serial</p>
          {assetId ? (
            <p className="tabular mt-1.5 text-[11.5px] leading-snug break-all" data-testid="machinery-asset-id">
              {assetId}
            </p>
          ) : (
            <p className="mt-1.5 text-[11.5px] leading-snug text-slate-strong">Read the plate and choose the serial.</p>
          )}
        </div>
        {error ? <Notice tone="rust" title={error} role="alert" /> : null}
        <Button
          block
          disabled={!assetId}
          disabledReason="Read the plate first. Registration needs a serial to hash."
          onClick={register}
          data-testid="machinery-register"
        >
          Register to {merchant.name}
        </Button>
        {registered ? (
          <Notice
            tone="moss"
            icon={<CheckCircle2 {...ICON} aria-hidden />}
            title={`${registered.label} registered${value ? ` at ${formatMoney(value)}` : ""}.`}
            role="status"
            data-testid="machinery-registered"
          >
            <span className="tabular break-all">{registered.assetId}</span>
          </Notice>
        ) : null}
      </div>
    </div>
  );
}
