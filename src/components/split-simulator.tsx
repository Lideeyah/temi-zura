"use client";

import { useId, useMemo, useState } from "react";
import { ASSET_PRESETS, CATEGORY_COPY, SIMULATOR_HORIZON, SIMULATOR_VALUE } from "@/lib/catalog";
import { TIER1_SPLIT_BPS, TIER1_WITHDRAWAL_FEE_BPS } from "@/lib/constants";
import { formatBps, formatBpsShort, formatMoney, nairaToKobo } from "@/lib/format";
import { planReserve, reserveTargetBps, settlementFee, type ReserveCategory } from "@/lib/settlement";
import { Card, cx, Money } from "./ui";

export function SplitSimulator() {
  const valueId = useId();
  const horizonId = useId();
  const [valueNaira, setValueNaira] = useState<number>(SIMULATOR_VALUE.initial);
  const [category, setCategory] = useState<ReserveCategory>("movable");
  const [months, setMonths] = useState<number>(SIMULATOR_HORIZON.initial);

  const value = nairaToKobo(valueNaira);
  const plan = useMemo(() => planReserve(value, category, months), [value, category, months]);
  const horizonTier1 = plan.monthlyTier1 * months;
  const horizonTier2 = plan.monthlyTier2 * months;
  const tier2Bps = 10_000 - TIER1_SPLIT_BPS;

  return (
    <Card className="overflow-hidden" aria-labelledby="sim-title">
      <div className="grid lg:grid-cols-[1.1fr_1fr]">
        <div className="space-y-7 border-b border-hairline p-5 sm:p-7 lg:border-r lg:border-b-0">
          <div>
            <p className="label">Split simulator</p>
            <h3 id="sim-title" className="mt-1 text-lg font-semibold tracking-tight">
              What would your reserve look like?
            </h3>
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor={valueId} className="text-sm font-medium">
                Replacement value
              </label>
              <Money kobo={value} className="text-xl font-medium" testId="sim-value" />
            </div>
            <input
              id={valueId}
              type="range"
              min={SIMULATOR_VALUE.min}
              max={SIMULATOR_VALUE.max}
              step={SIMULATOR_VALUE.step}
              value={valueNaira}
              onChange={(e) => setValueNaira(Number(e.target.value))}
              aria-valuetext={formatMoney(value)}
              data-testid="sim-value-slider"
              className="mt-3 h-10 w-full cursor-pointer"
            />
            <div className="flex justify-between text-xs text-muted">
              <Money kobo={nairaToKobo(SIMULATOR_VALUE.min)} />
              <Money kobo={nairaToKobo(SIMULATOR_VALUE.max)} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Preset assets">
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
                      "min-h-10 rounded-full border px-3.5 text-sm transition-colors",
                      active ? "border-ink bg-ink text-surface" : "border-hairline bg-surface text-ink hover:border-ink/40",
                    )}
                  >
                    {preset.label} · <span className="num">{formatMoney(preset.value)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <fieldset>
            <legend className="text-sm font-medium">Category</legend>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {(Object.keys(CATEGORY_COPY) as ReserveCategory[]).map((key) => {
                const active = category === key;
                return (
                  <label
                    key={key}
                    className={cx(
                      "flex cursor-pointer flex-col gap-1 rounded-control border p-3.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink",
                      active ? "border-ink bg-ink/[0.03]" : "border-hairline hover:border-ink/30",
                    )}
                  >
                    <input
                      type="radio"
                      name="category"
                      value={key}
                      checked={active}
                      onChange={() => setCategory(key)}
                      className="sr-only"
                      data-testid={`sim-category-${key}`}
                    />
                    <span className="flex items-baseline justify-between gap-2 text-sm font-medium">
                      {CATEGORY_COPY[key].title}
                      <span className="num text-muted">{formatBpsShort(reserveTargetBps(key))}</span>
                    </span>
                    <span className="text-xs leading-5 text-muted">{CATEGORY_COPY[key].reason}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor={horizonId} className="text-sm font-medium">
                Funding horizon
              </label>
              <span className="num text-xl font-medium" data-testid="sim-months">
                {months} {months === 1 ? "month" : "months"}
              </span>
            </div>
            <input
              id={horizonId}
              type="range"
              min={SIMULATOR_HORIZON.min}
              max={SIMULATOR_HORIZON.max}
              step={1}
              value={months}
              onChange={(e) => setMonths(Number(e.target.value))}
              aria-valuetext={`${months} months`}
              data-testid="sim-horizon-slider"
              className="mt-3 h-10 w-full cursor-pointer"
            />
          </div>
        </div>

        <div className="flex flex-col gap-6 bg-paper/50 p-5 sm:p-7">
          <div>
            <p className="label">Reserve target · {formatBpsShort(reserveTargetBps(category))} of value</p>
            <Money kobo={plan.target} className="mt-1 block text-3xl font-medium tracking-tight" testId="sim-target" />
          </div>
          <div>
            <p className="label">Monthly contribution</p>
            <Money kobo={plan.monthly} className="mt-1 block text-2xl font-medium" testId="sim-monthly" />
            <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-hairline" aria-hidden>
              <div className="bg-ink" style={{ width: `${TIER1_SPLIT_BPS / 100}%` }} />
              <div className="bg-moss" style={{ width: `${tier2Bps / 100}%` }} />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="flex items-center gap-1.5 text-muted">
                  <span className="size-2 rounded-full bg-ink" aria-hidden /> Tier 1 · yours · {formatBpsShort(TIER1_SPLIT_BPS)}
                </dt>
                <dd>
                  <Money kobo={plan.monthlyTier1} className="font-medium" testId="sim-monthly-tier1" />
                </dd>
              </div>
              <div>
                <dt className="flex items-center gap-1.5 text-muted">
                  <span className="size-2 rounded-full bg-moss" aria-hidden /> Tier 2 · mutual · {formatBpsShort(tier2Bps)}
                </dt>
                <dd>
                  <Money kobo={plan.monthlyTier2} className="font-medium" testId="sim-monthly-tier2" />
                </dd>
              </div>
            </dl>
          </div>
          <div className="mt-auto divide-y divide-hairline border-t border-hairline text-sm">
            <p className="flex justify-between gap-3 py-2.5">
              <span className="text-muted">Yours after {months} {months === 1 ? "month" : "months"}</span>
              <Money kobo={horizonTier1} testId="sim-horizon-tier1" />
            </p>
            <p className="flex justify-between gap-3 py-2.5">
              <span className="text-muted">Paid into the mutual buffer</span>
              <Money kobo={horizonTier2} testId="sim-horizon-tier2" />
            </p>
            <p className="flex justify-between gap-3 py-2.5">
              <span className="text-muted">Fee to withdraw your Tier 1</span>
              <span className="num" data-testid="sim-withdraw-fee">{formatBps(TIER1_WITHDRAWAL_FEE_BPS)}</span>
            </p>
            <p className="flex justify-between gap-3 py-2.5">
              <span className="text-muted">Fee on a loss your Tier 1 covers</span>
              <Money kobo={settlementFee(0)} testId="sim-tier1-claim-fee" />
            </p>
          </div>
        </div>
      </div>
    </Card>
  );
}
