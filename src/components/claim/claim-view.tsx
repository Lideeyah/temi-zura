"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Cog, Store } from "lucide-react";
import { INSTANT_TIER2_CAP_BPS, PROTOCOL_SETTLEMENT_FEE_BPS } from "@/lib/constants";
import { activeMerchant, actions, getDemo, useDemo } from "@/lib/demo/store";
import type { MerchantId } from "@/lib/demo/seed";
import { formatBps, formatBpsShort, formatMoney, formatMoneyExact, parseMoneyInput } from "@/lib/format";
import { suggestedClaimLoss } from "@/lib/demo/claim-default";
import { REPLAY_DISCLOSURE } from "@/lib/sweep";
import { quote as quoteClaim, SettlementError, type Quote } from "@/lib/settlement";
import { Badge, Button, cx, Field, ICON, MetricRow, Notice, TextInput } from "../ui/primitives";
import { CheckCircle2 } from "lucide-react";
import { VaultSkeleton } from "../vault/skeleton";
import { IdentityGate, type IdentityResult } from "./identity-gate";
import { Receipt, type ReceiptData } from "./receipt";
import { SweepPanel, type GateState, type SweepAttempt } from "./sweep-panel";

function sweepLedgerEntry(attempt: SweepAttempt) {
  const v = attempt.verdict;
  const errors = [v.tremor, v.parallax].filter((g) => !g.pass).map((g) => (g as { error: string }).error);
  const metrics = `σ×10⁴ ${v.jitter} · parallax ${v.components.score}`;
  if (attempt.mode === "spoof") {
    return { status: "refused" as const, title: "Spoof attempt refused", detail: errors.join(" · ") || metrics, hash: attempt.evidenceHash };
  }
  if (!v.pass) {
    return { status: "refused" as const, title: `Sweep refused · ${attempt.mode}`, detail: errors.join(" · "), hash: attempt.evidenceHash };
  }
  return {
    status: "ok" as const,
    title: attempt.mode === "replayed" ? "Sweep passed on labelled substitutes" : "Sweep passed",
    detail: attempt.mode === "replayed" ? `${metrics} · ${REPLAY_DISCLOSURE}` : metrics,
    hash: attempt.evidenceHash,
  };
}

export function ClaimView({ onBusyChange }: { onBusyChange?: (busy: boolean) => void }) {
  const demo = useDemo();
  if (!demo) return <VaultSkeleton />;
  const merchant = activeMerchant(demo);
  return <ClaimFlow key={merchant.id} merchantId={merchant.id} onBusyChange={onBusyChange} />;
}

function Step({ index, title, aside, children }: { index: number; title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="enter border-t border-hairline pt-5 first:border-t-0 first:pt-0" style={{ "--i": index } as React.CSSProperties}>
      <header className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="flex items-baseline gap-2.5 text-[15px] font-semibold tracking-[-0.02em]">
          <span className="tabular text-[12px] font-normal text-slate-soft">{String(index).padStart(2, "0")}</span>
          {title}
        </h3>
        {aside}
      </header>
      {children}
    </section>
  );
}

function ClaimFlow({ merchantId, onBusyChange }: { merchantId: MerchantId; onBusyChange?: (busy: boolean) => void }) {
  const demo = useDemo()!;
  const merchant = demo.merchants[merchantId];
  const [assetId, setAssetId] = useState(merchant.book.assets[0]?.assetId ?? "");
  const asset = merchant.book.assets.find((a) => a.assetId === assetId) ?? merchant.book.assets[0];
  const [lossText, setLossText] = useState("");
  const [sweep, setSweep] = useState<SweepAttempt | null>(null);
  const [identity, setIdentity] = useState<IdentityResult>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  useEffect(() => {
    if (!asset) return;
    setLossText(formatMoneyExact(suggestedClaimLoss(asset)));
    setSweep(null);
    setIdentity(null);
    setReceipt(null);
    // Suggest once per asset. The suggestion never reads a balance, so a deposit cannot change the claim.
  }, [asset?.assetId]);

  const loss = parseMoneyInput(lossText);
  // Recomputed from the live book and pool on every render, so it always agrees with the header.
  const quoted = useMemo((): { ok: true; q: Quote } | { ok: false; error: string } | null => {
    // Once settled, show the quote that was settled, not one recomputed against the new balance.
    if (receipt) return { ok: true, q: receipt.quote };
    if (!asset) return null;
    try {
      return { ok: true, q: quoteClaim(asset.assetId, loss ?? 0, merchant.book, demo.pool) };
    } catch (e) {
      return { ok: false, error: e instanceof SettlementError ? e.message : "InvalidClaimAmount" };
    }
  }, [asset, loss, merchant.book, demo.pool, receipt]);

  const onAttempt = useCallback(
    (attempt: SweepAttempt) => {
      actions.recordSweep(merchantId, sweepLedgerEntry(attempt));
      if (attempt.mode !== "spoof") setSweep(attempt);
    },
    [merchantId],
  );
  const onIdentity = useCallback((r: IdentityResult) => setIdentity(r), []);

  if (!asset) {
    return (
      <div className="ruled rounded-control border border-hairline px-4 py-10 text-center text-[13px] text-slate-strong">
        {merchant.name} has no registered asset yet. Register one from the vault first.
      </div>
    );
  }

  const sweepValid = Boolean(sweep?.verdict.pass);
  const identityState: GateState = identity === null ? "pending" : identity.pass ? "pass" : "fail";
  const identityDetail =
    identity === null
      ? asset.track === "machinery"
        ? "Re-read serial must hash to the registered assetId exactly."
        : "Observed H3 cell must equal the registered cell exactly."
      : identity.pass
        ? identity.detail
        : identity.error;
  const canSettle = sweepValid && identity?.pass === true && quoted?.ok === true && !receipt;

  function settle() {
    if (!canSettle || !quoted?.ok || !sweep || loss === null) return;
    // Recompute against the store as it is at this instant, not the last render.
    const before = getDemo();
    const m = before.merchants[merchantId];
    let q: Quote;
    try {
      q = quoteClaim(asset.assetId, loss, m.book, before.pool);
    } catch {
      return;
    }
    const credited = actions.settleClaim(merchantId, q, sweep.evidenceHash);
    const after = getDemo().merchants[merchantId];
    setReceipt({
      at: new Date().toISOString(),
      merchantName: m.name,
      assetLabel: asset.label,
      assetId: asset.assetId,
      quote: q,
      tier1Before: m.book.tier1,
      tier1After: after.book.tier1,
      pool: before.pool.balance,
      lifetimeDeposits: m.book.lifetimeDeposits,
      lifetimeTier2Drawn: m.book.lifetimeTier2Drawn,
      creditedToTier1: credited,
      evidenceHash: sweep.evidenceHash,
      sweepMode: sweep.mode === "replayed" ? "replayed" : "measured",
      camera: sweep.camera,
    });
  }

  return (
    <div className="space-y-6">
      <p className="max-w-[62ch] text-[13px] leading-relaxed text-slate-strong">
        Three gates, a three-second sweep, nothing uploaded. Every refusal is named, with the number that failed it.
      </p>

      <Step index={1} title="What this claim would do">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-4">
            <div role="radiogroup" aria-label="Asset" className="space-y-2">
              {merchant.book.assets.map((a) => {
                const Icon = a.track === "machinery" ? Cog : Store;
                const active = a.assetId === asset.assetId;
                return (
                  <button
                    key={a.assetId}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setAssetId(a.assetId)}
                    disabled={Boolean(receipt)}
                    className={cx(
                      "focus-ring flex min-h-11 w-full items-center gap-3 rounded-control border px-3.5 py-2.5 text-left transition-colors duration-150",
                      active ? "border-ink bg-card" : "border-hairline bg-paper-raised hover:bg-ink/[0.04]",
                    )}
                  >
                    <Icon {...ICON} className="shrink-0 text-slate-strong" aria-hidden />
                    <span className="flex-1 text-[12.5px] font-medium">{a.label}</span>
                    <span className="tabular text-[11.5px] text-slate-strong">{formatMoney(a.declaredValue)}</span>
                  </button>
                );
              })}
            </div>
            <Field
              label="Claimed loss"
              suffix={loss !== null ? formatMoney(loss) : "naira"}
              error={quoted && !quoted.ok ? <span data-testid="claim-error">{quoted.error}</span> : null}
            >
              <TextInput
                inputMode="decimal"
                autoComplete="off"
                value={lossText}
                onChange={(e) => setLossText(e.target.value)}
                disabled={Boolean(receipt)}
                data-testid="claim-loss"
              />
            </Field>
          </div>

          {quoted?.ok ? (
            <div className="enter rounded-control border border-hairline bg-paper-raised px-3.5 py-3" data-testid="claim-quote">
              <MetricRow
                label={receipt ? "Your Tier 1 at settlement" : "Your Tier 1 now"}
                value={<span data-testid="quote-tier1-balance">{formatMoney(receipt ? receipt.tier1Before : merchant.book.tier1)}</span>}
              />
              <MetricRow label="From your Tier 1" value={<span data-testid="quote-tier1-draw">{formatMoney(quoted.q.tier1Draw)}</span>} />
              <MetricRow
                label="From the mutual buffer"
                value={<span data-testid="quote-tier2-draw">{formatMoney(quoted.q.tier2Draw)}</span>}
                tone="moss"
              />
              <MetricRow
                label={`Fee · ${formatBps(PROTOCOL_SETTLEMENT_FEE_BPS)} of the mutual draw`}
                value={<span data-testid="quote-fee">{formatMoney(quoted.q.settlementFee)}</span>}
              />
              <MetricRow label="Net payout" value={<span data-testid="quote-net">{formatMoney(quoted.q.netPayout)}</span>} strong />
              {quoted.q.uncovered > 0 ? <MetricRow label="Not covered" value={formatMoney(quoted.q.uncovered)} tone="rust" /> : null}
              <div className="mt-1.5 border-t border-hairline pt-2">
                {quoted.q.instant ? (
                  <Badge tone="moss">instant · ≤ {formatBpsShort(INSTANT_TIER2_CAP_BPS)} of pool</Badge>
                ) : (
                  <Badge tone="ochre">queued · above {formatBpsShort(INSTANT_TIER2_CAP_BPS)} of pool</Badge>
                )}
              </div>
              {quoted.q.tier2Draw === 0 ? (
                <p className="mt-2 text-[11px] leading-snug text-moss">
                  Your own Tier 1 covers all of it. No pool draw, so no fee: {formatMoney(0)}.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </Step>

      <Step index={2} title="Gates 1 and 2 · the sweep">
        <SweepPanel onAttempt={onAttempt} onBusyChange={onBusyChange} identityState={identityState} identityDetail={identityDetail} />
      </Step>

      <Step
        index={3}
        title="Gate 3 · identity"
        aside={<Badge tone={identityState === "pass" ? "moss" : identityState === "fail" ? "rust" : "neutral"}>{identityState === "pass" ? "passed" : identityState === "fail" ? "refused" : "waiting"}</Badge>}
      >
        <IdentityGate key={asset.assetId} asset={asset} onResult={onIdentity} />
      </Step>

      <Step index={4} title="Settle">
        {!receipt ? (
          <Button
            block
            onClick={settle}
            disabled={!canSettle}
            disabledReason={
              !sweepValid
                ? "Waiting on gates 1 and 2: the sweep has not passed."
                : identity?.pass !== true
                  ? "Waiting on gate 3: identity has not matched."
                  : "Fix the claimed loss to continue."
            }
            data-testid="claim-settle"
          >
            Settle the claim
          </Button>
        ) : (
          <div className="space-y-3">
            <Notice tone="moss" icon={<CheckCircle2 {...ICON} aria-hidden />} title={`${formatMoney(receipt.creditedToTier1)} credited to your Tier 1.`}>
              Close this sheet to withdraw it, at {formatBps(0)}.
            </Notice>
            <Receipt data={receipt} />
          </div>
        )}
      </Step>
    </div>
  );
}
