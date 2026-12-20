"use client";

import { CheckCircle2, Clock } from "lucide-react";
import {
  INSTANT_TIER2_CAP_BPS,
  LIFETIME_DEPOSIT_MULTIPLE,
  PROTOCOL_SETTLEMENT_FEE_BPS,
  TIER2_DRAW_CAP_BPS,
} from "@/lib/constants";
import { formatBps, formatBpsShort, formatMoney, formatTimestamp } from "@/lib/format";
import { FOOTAGE_DISCLOSURE, REPLAY_DISCLOSURE } from "@/lib/sweep";
import type { BindingTerm, Quote } from "@/lib/settlement";
import { Badge, cx, ICON, MetricRow, Notice } from "../ui/primitives";

export interface ReceiptData {
  at: string;
  merchantName: string;
  assetLabel: string;
  assetId: string;
  quote: Quote;
  tier1Before: number;
  tier1After: number;
  pool: number;
  lifetimeDeposits: number;
  lifetimeTier2Drawn: number;
  creditedToTier1: number;
  evidenceHash: string;
  sweepMode: "measured" | "replayed";
  camera: "live" | "footage";
}

/** A MetricRow with its arithmetic written underneath, so a merchant can follow it and dispute it. */
function Line({
  label,
  formula,
  value,
  binding,
  testId,
  strong,
  tone,
}: {
  label: string;
  formula?: string;
  value: number;
  binding?: boolean;
  testId?: string;
  strong?: boolean;
  tone?: "moss" | "rust";
}) {
  return (
    <div className={cx("-mx-2 rounded-chip px-2", binding && "bg-moss/7")}>
      <MetricRow
        label={
          <span className={cx("flex flex-wrap items-center gap-1.5", strong && "font-medium text-ink")}>
            {label}
            {binding ? <Badge tone="moss">binding</Badge> : null}
          </span>
        }
        value={<span data-testid={testId}>{formatMoney(value)}</span>}
        strong={strong}
        tone={tone}
      />
      {formula ? <p className="tabular -mt-1 pb-1.5 text-[10.5px] leading-snug break-words text-slate-soft">{formula}</p> : null}
    </div>
  );
}

export function Receipt({ data }: { data: ReceiptData }) {
  const q = data.quote;
  const t = q.terms;
  const is = (term: BindingTerm) => q.binding === term;

  return (
    <div className="enter space-y-3" data-testid="receipt">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Settlement receipt</p>
          <h3 className="mt-1 text-[15px] font-semibold tracking-[-0.02em]">
            {data.assetLabel} · {data.merchantName}
          </h3>
          <p className="tabular mt-0.5 text-[11px] text-slate-soft">{formatTimestamp(data.at)}</p>
        </div>
        {q.instant ? (
          <Badge tone="moss" data-testid="receipt-instant">
            <CheckCircle2 {...ICON} size={12} aria-hidden /> Settled instantly
          </Badge>
        ) : (
          <Badge tone="ochre">
            <Clock {...ICON} size={12} aria-hidden /> Queued for review
          </Badge>
        )}
      </div>

      {data.sweepMode === "replayed" ? (
        <Notice tone="ochre" title={<span data-testid="receipt-disclosure">{REPLAY_DISCLOSURE}</span>} />
      ) : null}
      {data.camera === "footage" && data.sweepMode === "measured" ? <Notice tone="ochre" title={FOOTAGE_DISCLOSURE} /> : null}

      <div className="cascade rounded-control border border-hairline bg-card px-3.5 py-2.5">
        <Line label="Claimed loss" value={q.claimedLoss} />
        <Line
          label="Tier 1 draw · your own reserve"
          formula={`min(claimed ${formatMoney(q.claimedLoss)}, Tier 1 ${formatMoney(data.tier1Before)})`}
          value={q.tier1Draw}
          testId="receipt-tier1-draw"
        />
        <p className="eyebrow mt-2 border-t border-hairline pt-2.5 pb-1">Tier 2 draw = min of four terms</p>
        <Line label="Remaining loss" formula="claimed − Tier 1 draw" value={t.remainingLoss} binding={is("remainingLoss")} />
        <Line
          label={`${formatBpsShort(TIER2_DRAW_CAP_BPS)} of pool`}
          formula={`${formatBpsShort(TIER2_DRAW_CAP_BPS)} × ${formatMoney(t.pool)}`}
          value={t.poolCap}
          binding={is("poolCap")}
        />
        <Line
          label="Lifetime headroom"
          formula={`${LIFETIME_DEPOSIT_MULTIPLE} × ${formatMoney(data.lifetimeDeposits)} − ${formatMoney(data.lifetimeTier2Drawn)} already drawn`}
          value={t.lifetimeHeadroom}
          binding={is("lifetimeHeadroom")}
        />
        <Line label="Pool" value={t.pool} binding={is("pool")} />
        <div className="cascade mt-2 border-t border-hairline pt-1.5">
          <Line label="Tier 2 draw · mutual buffer" value={q.tier2Draw} testId="receipt-tier2-draw" strong tone="moss" />
          <Line label="Payout" formula="Tier 1 draw + Tier 2 draw" value={q.payout} testId="receipt-payout" strong />
          <Line
            label="Settlement fee"
            formula={`${formatBps(PROTOCOL_SETTLEMENT_FEE_BPS)} × Tier 2 draw ${formatMoney(q.tier2Draw)} · nothing on Tier 1`}
            value={q.settlementFee}
            testId="receipt-fee"
            tone="rust"
          />
          <Line label="Net payout" formula="payout − fee" value={q.netPayout} testId="receipt-net" strong />
          <Line
            label="Credited to Tier 1"
            formula={q.instant ? "Tier 2 draw − fee. Your Tier 1 portion stays in Tier 1, released for this loss." : "Credited when review clears"}
            value={data.creditedToTier1}
            testId="receipt-credited"
          />
          <MetricRow
            label="Tier 1 balance"
            value={
              <>
                {formatMoney(data.tier1Before)} → <span data-testid="receipt-tier1-after">{formatMoney(data.tier1After)}</span>
              </>
            }
            strong
          />
        </div>
      </div>
      <div className="space-y-0.5 text-[10.5px] leading-snug text-slate-soft">
        <p>
          Instant when the mutual draw is at or below {formatBpsShort(INSTANT_TIER2_CAP_BPS)} of the pool,{" "}
          <span className="tabular text-slate-strong">{formatMoney(q.instantThreshold)}</span>.
        </p>
        <p className="tabular break-all">evidence sha256 {data.evidenceHash}</p>
        <p className="tabular break-all">asset {data.assetId}</p>
      </div>
    </div>
  );
}
