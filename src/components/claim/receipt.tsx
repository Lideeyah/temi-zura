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
import { Badge, ButtonLink, Card, cx, Money } from "../ui";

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

function Line({
  label,
  formula,
  value,
  binding,
  testId,
  strong,
}: {
  label: string;
  formula?: string;
  value: number;
  binding?: boolean;
  testId?: string;
  strong?: boolean;
}) {
  return (
    <div className={cx("grid grid-cols-[1fr_auto] gap-x-4 px-5 py-2.5", binding && "bg-moss/[0.07]")}>
      <div className="min-w-0">
        <p className={cx("text-sm", strong && "font-semibold")}>
          {label} {binding ? <Badge tone="moss" className="ml-1">binding</Badge> : null}
        </p>
        {formula ? <p className="num mt-0.5 text-[11.5px] break-words text-muted">{formula}</p> : null}
      </div>
      <p className={cx("num text-right text-sm", strong && "text-base font-semibold")} data-testid={testId}>
        {formatMoney(value)}
      </p>
    </div>
  );
}

export function Receipt({ data }: { data: ReceiptData }) {
  const q = data.quote;
  const t = q.terms;
  const is = (term: BindingTerm) => q.binding === term;

  return (
    <Card className="overflow-hidden" data-testid="receipt">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline px-5 py-4">
        <div>
          <p className="label">Settlement receipt</p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight">
            {data.assetLabel} · {data.merchantName}
          </h2>
          <p className="num mt-1 text-xs text-muted">{formatTimestamp(data.at)}</p>
        </div>
        {q.instant ? (
          <Badge tone="moss" data-testid="receipt-instant">
            <CheckCircle2 className="size-3.5" aria-hidden /> Settled instantly
          </Badge>
        ) : (
          <Badge tone="ochre">
            <Clock className="size-3.5" aria-hidden /> Queued for review
          </Badge>
        )}
      </div>

      {data.sweepMode === "replayed" ? (
        <p className="border-b border-ochre/30 bg-ochre/[0.08] px-5 py-3 text-sm font-medium text-ochre" data-testid="receipt-disclosure">
          {REPLAY_DISCLOSURE}
        </p>
      ) : null}
      {data.camera === "footage" ? (
        <p className="border-b border-ochre/30 bg-ochre/[0.08] px-5 py-3 text-sm text-ochre">{FOOTAGE_DISCLOSURE}</p>
      ) : null}

      <div className="divide-y divide-hairline">
        <Line label="Claimed loss" value={q.claimedLoss} />
        <Line
          label="Tier 1 draw · your own reserve"
          formula={`min(claimed ${formatMoney(q.claimedLoss)}, Tier 1 ${formatMoney(data.tier1Before)})`}
          value={q.tier1Draw}
          testId="receipt-tier1-draw"
        />
        <div className="bg-paper/60 px-5 pt-3 pb-1">
          <p className="label">Tier 2 draw = min of four terms</p>
        </div>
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
        <Line label="Tier 2 draw · mutual buffer" value={q.tier2Draw} testId="receipt-tier2-draw" strong />
        <Line label="Payout" formula="Tier 1 draw + Tier 2 draw" value={q.payout} testId="receipt-payout" strong />
        <Line
          label="Settlement fee"
          formula={`${formatBps(PROTOCOL_SETTLEMENT_FEE_BPS)} × Tier 2 draw ${formatMoney(q.tier2Draw)} · nothing on Tier 1`}
          value={q.settlementFee}
          testId="receipt-fee"
        />
        <Line label="Net payout" formula="payout − fee" value={q.netPayout} testId="receipt-net" strong />
        <Line
          label="Credited to Tier 1"
          formula={q.instant ? "Tier 2 draw − fee. Your Tier 1 portion stays in Tier 1, released for this loss." : "Credited when review clears"}
          value={data.creditedToTier1}
          testId="receipt-credited"
        />
        <div className="grid grid-cols-[1fr_auto] gap-x-4 px-5 py-2.5">
          <p className="text-sm">Tier 1 balance</p>
          <p className="num text-right text-sm">
            {formatMoney(data.tier1Before)} → <Money kobo={data.tier1After} className="font-semibold" testId="receipt-tier1-after" />
          </p>
        </div>
        <div className="px-5 py-2.5 text-xs text-muted">
          <p>
            Instant when the mutual draw is at or below {formatBpsShort(INSTANT_TIER2_CAP_BPS)} of the pool,{" "}
            <span className="num text-ink">{formatMoney(q.instantThreshold)}</span>.
          </p>
          <p className="num mt-1 break-all">evidence sha256 {data.evidenceHash}</p>
          <p className="num mt-0.5 break-all">asset {data.assetId}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 border-t border-hairline px-5 py-4">
        <ButtonLink href="/vault">Withdraw it from the vault</ButtonLink>
      </div>
    </Card>
  );
}
