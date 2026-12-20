"use client";

import { useMemo, useState } from "react";
import { ASSET_PRESETS, CATEGORY_COPY, SIMULATOR_HORIZON, SIMULATOR_VALUE } from "@/lib/catalog";
import { LIFETIME_DEPOSIT_MULTIPLE, TIER1_SPLIT_BPS, TIER1_WITHDRAWAL_FEE_BPS } from "@/lib/constants";
import { formatBps, formatBpsShort, formatMoney, nairaToKobo } from "@/lib/format";
import { planReserve, reserveTargetBps, settlementFee, type ReserveCategory } from "@/lib/settlement";
import { CountUpMoney } from "./motion/count-up";
import { Card, cx, MetricRow, Segmented, StatusDot } from "./ui/primitives";

/**
 * The reserve-sizing calculator. The first interactive thing on the page:
 * the merchant puts in their own asset and sees the split come back.
 */
export function SplitSimulator() {
  const [valueNaira, setValueNaira] = useState<number>(SIMULATOR_VALUE.initial);
  const [category, setCategory] = useState<ReserveCategory>("movable");
  const [months, setMonths] = useState<number>(SIMULATOR_HORIZON.initial);

  const value = nairaToKobo(valueNaira);
  const plan = useMemo(() => planReserve(value, category, months), [value, category, months]);
  const tier2Bps = 10_000 - TIER1_SPLIT_BPS;
  const monthsLabel = `${months} ${months === 1 ? "month" : "months"}`;

  return (
    <Card aria-labelledby="sim-title">
      <div className="p-5 sm:p-7">
        <p className="eyebrow">Reserve sizing</p>
        <h2 id="sim-title" className="mt-1 text-[15px] font-semibold tracking-[-0.02em]">
          Put in the thing your business runs on
        </h2>

        <div className="mt-5 space-y-5">
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="sim-value-input" className="eyebrow">
                Replacement value
              </label>
              <span className="tabular text-[13px] font-medium" data-testid="sim-value">
                {formatMoney(value)}
              </span>
            </div>
            <input
              id="sim-value-input"
              type="range"
              min={SIMULATOR_VALUE.min}
              max={SIMULATOR_VALUE.max}
              step={SIMULATOR_VALUE.step}
              value={valueNaira}
              onChange={(e) => setValueNaira(Number(e.target.value))}
              aria-valuetext={formatMoney(value)}
              data-testid="sim-value-slider"
              className="temi-range mt-1"
            />
            <div className="flex justify-between text-[9.5px] text-slate-soft">
              <span className="tabular">{formatMoney(nairaToKobo(SIMULATOR_VALUE.min))}</span>
              <span className="tabular">{formatMoney(nairaToKobo(SIMULATOR_VALUE.max))}</span>
            </div>
            <div className="mt-3 divide-y divide-hairline rounded-control border border-hairline" role="group" aria-label="Preset assets">
              {ASSET_PRESETS.map((preset) => {
                const active = value === preset.value && category === preset.category;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setValueNaira(preset.value / 100);
                      setCategory(preset.category);
                    }}
                    aria-pressed={active}
                    data-testid={`sim-preset-${preset.id}`}
                    className={cx(
                      "focus-ring flex min-h-10 w-full items-center justify-between gap-3 px-3 text-left text-[12px] transition-colors duration-150 first:rounded-t-control last:rounded-b-control",
                      active ? "bg-ink text-paper" : "bg-card text-slate-strong hover:bg-ink/[0.04]",
                    )}
                  >
                    <span className="truncate">{preset.label}</span>
                    <span className="tabular shrink-0">{formatMoney(preset.value)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="eyebrow">Category</p>
            <div className="mt-1.5">
              <Segmented
                stretch
                label="Category"
                value={category}
                onChange={setCategory}
                options={(Object.keys(CATEGORY_COPY) as ReserveCategory[]).map((key) => ({
                  id: key,
                  label: `${key === "movable" ? "Machinery" : "Property"} · ${formatBpsShort(reserveTargetBps(key))}`,
                  testId: `sim-category-${key}`,
                }))}
              />
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-slate-strong">
              {CATEGORY_COPY[category].title}. {CATEGORY_COPY[category].reason}
            </p>
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="sim-horizon-input" className="eyebrow">
                Funding horizon
              </label>
              <span className="tabular text-[13px] font-medium" data-testid="sim-months">
                {monthsLabel}
              </span>
            </div>
            <input
              id="sim-horizon-input"
              type="range"
              min={SIMULATOR_HORIZON.min}
              max={SIMULATOR_HORIZON.max}
              step={1}
              value={months}
              onChange={(e) => setMonths(Number(e.target.value))}
              aria-valuetext={monthsLabel}
              data-testid="sim-horizon-slider"
              className="temi-range mt-1"
            />
            <div className="flex justify-between text-[9.5px] text-slate-soft">
              <span className="tabular">{SIMULATOR_HORIZON.min} month</span>
              <span className="tabular">{SIMULATOR_HORIZON.max} months</span>
            </div>
          </div>
        </div>
      </div>

      <div className="border-t border-hairline bg-paper-raised p-5 sm:p-7">
        <p className="eyebrow">Reserve target · {formatBpsShort(reserveTargetBps(category))} of value</p>
        <p className="mt-1 text-[30px] leading-none font-medium tracking-[-0.03em]">
          <CountUpMoney kobo={plan.target} duration={420} testId="sim-target" />
        </p>
        <div className="draw mt-4 flex h-1.5 overflow-hidden rounded-dot bg-hairline" style={{ "--i": 4 } as React.CSSProperties} aria-hidden>
          <div className="bg-ink" style={{ width: `${TIER1_SPLIT_BPS / 100}%` }} />
          <div className="bg-moss" style={{ width: `${tier2Bps / 100}%` }} />
        </div>
        <div className="mt-3">
          <MetricRow label="Monthly contribution" value={<CountUpMoney kobo={plan.monthly} duration={420} testId="sim-monthly" />} strong />
          <MetricRow
            label={
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-1.5 rounded-dot bg-ink" aria-hidden /> Tier 1 · yours · {formatBpsShort(TIER1_SPLIT_BPS)}
              </span>
            }
            value={<span data-testid="sim-monthly-tier1">{formatMoney(plan.monthlyTier1)}</span>}
          />
          <MetricRow
            label={
              <span className="flex items-center gap-1.5">
                <StatusDot tone="moss" /> Tier 2 · mutual · {formatBpsShort(tier2Bps)}
              </span>
            }
            value={<span data-testid="sim-monthly-tier2">{formatMoney(plan.monthlyTier2)}</span>}
            tone="moss"
          />
          <div className="my-1.5 border-t border-hairline" />
          <MetricRow label={`Yours after ${monthsLabel}`} value={<span data-testid="sim-horizon-tier1">{formatMoney(plan.monthlyTier1 * months)}</span>} />
          <MetricRow label="Paid into the mutual buffer" value={<span data-testid="sim-horizon-tier2">{formatMoney(plan.monthlyTier2 * months)}</span>} />
          <MetricRow
            label={`Mutual claim ceiling · ${LIFETIME_DEPOSIT_MULTIPLE}× deposits`}
            value={formatMoney(LIFETIME_DEPOSIT_MULTIPLE * plan.monthly * months)}
          />
          <MetricRow label="Fee to withdraw your Tier 1" value={<span data-testid="sim-withdraw-fee">{formatBps(TIER1_WITHDRAWAL_FEE_BPS)}</span>} tone="moss" />
          <MetricRow label="Fee on a loss your Tier 1 covers" value={<span data-testid="sim-tier1-claim-fee">{formatMoney(settlementFee(0))}</span>} tone="moss" />
        </div>
      </div>
    </Card>
  );
}
