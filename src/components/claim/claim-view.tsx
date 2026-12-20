"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { Cog, Store } from "lucide-react";
import { INSTANT_TIER2_CAP_BPS, PROTOCOL_SETTLEMENT_FEE_BPS } from "@/lib/constants";
import { activeMerchant, actions, getDemo, useDemo } from "@/lib/demo/store";
import type { MerchantId } from "@/lib/demo/seed";
import { formatBps, formatBpsShort, formatMoney, nairaToKobo, parseMoneyInput } from "@/lib/format";
import { REPLAY_DISCLOSURE } from "@/lib/sweep";
import { quote as quoteClaim, SettlementError, type Quote } from "@/lib/settlement";
import { Badge, Button, ButtonLink, Card, CardHeader, cx, Money, Row } from "../ui";
import { VaultSkeleton } from "../vault/skeleton";
import { IdentityGate, type IdentityResult } from "./identity-gate";
import { Receipt, type ReceiptData } from "./receipt";
import { SweepPanel, type GateState, type SweepAttempt } from "./sweep-panel";

const DEFAULT_MUTUAL_TOP_UP = nairaToKobo(305_000);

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
    title: attempt.mode === "replayed" ? "Sweep passed on replayed sensors" : "Sweep passed",
    detail: attempt.mode === "replayed" ? `${metrics} · ${REPLAY_DISCLOSURE}` : metrics,
    hash: attempt.evidenceHash,
  };
}

export function ClaimView() {
  const demo = useDemo();
  if (!demo) return <VaultSkeleton />;
  const merchant = activeMerchant(demo);
  return <ClaimFlow key={merchant.id} merchantId={merchant.id} />;
}

function ClaimFlow({ merchantId }: { merchantId: MerchantId }) {
  const demo = useDemo()!;
  const merchant = demo.merchants[merchantId];
  const lossId = useId();
  const [assetId, setAssetId] = useState(merchant.book.assets[0]?.assetId ?? "");
  const asset = merchant.book.assets.find((a) => a.assetId === assetId) ?? merchant.book.assets[0];
  const [lossText, setLossText] = useState("");
  const [sweep, setSweep] = useState<SweepAttempt | null>(null);
  const [identity, setIdentity] = useState<IdentityResult>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  useEffect(() => {
    if (!asset) return;
    const suggestion = Math.min(asset.declaredValue, merchant.book.tier1 + DEFAULT_MUTUAL_TOP_UP);
    setLossText(formatMoney(suggestion).replace("₦", ""));
    setSweep(null);
    setIdentity(null);
    setReceipt(null);
    // Suggest once per asset; later balance changes should not overwrite what was typed.
  }, [asset?.assetId]);

  const loss = parseMoneyInput(lossText);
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
      <Card className="p-8 text-center">
        <p className="text-muted">{merchant.name} has no registered asset yet.</p>
        <ButtonLink href="/vault/register" variant="secondary" className="mt-4">
          Register one first
        </ButtonLink>
      </Card>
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
    if (!canSettle || !quoted?.ok || !sweep) return;
    const before = getDemo();
    const m = before.merchants[merchantId];
    const credited = actions.settleClaim(merchantId, quoted.q, sweep.evidenceHash);
    const after = getDemo().merchants[merchantId];
    setReceipt({
      at: new Date().toISOString(),
      merchantName: m.name,
      assetLabel: asset.label,
      assetId: asset.assetId,
      quote: quoted.q,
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
      <div>
        <p className="label">File a claim · {merchant.name}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Prove the loss on your own hardware</h1>
        <p className="mt-2 max-w-prose text-muted">
          Three gates, a three-second sweep, nothing uploaded. Every refusal is named, with the number that failed it.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card>
          <CardHeader label="Step 1" title="What was lost" />
          <div className="space-y-4 p-5">
            <div role="radiogroup" aria-label="Asset" className="space-y-2">
              {merchant.book.assets.map((a) => (
                <button
                  key={a.assetId}
                  type="button"
                  role="radio"
                  aria-checked={a.assetId === asset.assetId}
                  onClick={() => setAssetId(a.assetId)}
                  className={cx(
                    "flex w-full min-h-12 items-center gap-3 rounded-control border p-3 text-left",
                    a.assetId === asset.assetId ? "border-ink bg-ink/[0.03]" : "border-hairline hover:border-ink/30",
                  )}
                >
                  {a.track === "machinery" ? <Cog className="size-4 text-muted" aria-hidden /> : <Store className="size-4 text-muted" aria-hidden />}
                  <span className="flex-1 text-sm font-medium">{a.label}</span>
                  <Money kobo={a.declaredValue} className="text-sm text-muted" />
                </button>
              ))}
            </div>
            <div>
              <label htmlFor={lossId} className="text-sm font-medium">
                Claimed loss
              </label>
              <div className="mt-2 flex items-center rounded-control border border-hairline bg-paper focus-within:border-ink">
                <span className="num pl-3 text-muted" aria-hidden>
                  ₦
                </span>
                <input
                  id={lossId}
                  inputMode="decimal"
                  autoComplete="off"
                  value={lossText}
                  onChange={(e) => setLossText(e.target.value)}
                  disabled={Boolean(receipt)}
                  data-testid="claim-loss"
                  className="num h-11 w-full bg-transparent px-2 outline-none"
                />
              </div>
              {quoted && !quoted.ok ? (
                <p className="num mt-2 text-sm text-rust" role="alert" data-testid="claim-error">
                  {quoted.error}
                </p>
              ) : null}
            </div>
            {quoted?.ok ? (
              <div className="divide-y divide-hairline rounded-control border border-hairline px-3" data-testid="claim-quote">
                <Row label="From your Tier 1">
                  <Money kobo={quoted.q.tier1Draw} />
                </Row>
                <Row label="From the mutual buffer">
                  <Money kobo={quoted.q.tier2Draw} className="text-moss" />
                </Row>
                <Row label={`Fee · ${formatBps(PROTOCOL_SETTLEMENT_FEE_BPS)} of the mutual draw`}>
                  <Money kobo={quoted.q.settlementFee} testId="quote-fee" />
                </Row>
                <Row label="Net payout">
                  <Money kobo={quoted.q.netPayout} className="font-semibold" testId="quote-net" />
                </Row>
                <Row label="Settlement">
                  {quoted.q.instant ? (
                    <Badge tone="moss">instant · ≤ {formatBpsShort(INSTANT_TIER2_CAP_BPS)} of pool</Badge>
                  ) : (
                    <Badge tone="ochre">queued · above {formatBpsShort(INSTANT_TIER2_CAP_BPS)} of pool</Badge>
                  )}
                </Row>
                {quoted.q.uncovered > 0 ? (
                  <Row label="Not covered">
                    <Money kobo={quoted.q.uncovered} className="text-rust" />
                  </Row>
                ) : null}
              </div>
            ) : null}
            {quoted?.ok && quoted.q.tier2Draw === 0 ? (
              <p className="text-sm text-moss">Your own Tier 1 covers all of it. No pool draw, so no fee: {formatMoney(0)}.</p>
            ) : null}
          </div>
        </Card>

        <Card>
          <CardHeader label="Step 2" title="The three gates" />
          <div className="p-5">
            <SweepPanel onAttempt={onAttempt} identityState={identityState} identityDetail={identityDetail} />
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader label="Step 3" title="Identity" aside={<Badge tone={identityState === "pass" ? "moss" : identityState === "fail" ? "rust" : "muted"}>Gate 3</Badge>} />
        <div className="p-5">
          <IdentityGate key={asset.assetId} asset={asset} onResult={onIdentity} />
        </div>
      </Card>

      {!receipt ? (
        <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm">
            <p className="font-medium">Step 4 · Settle</p>
            <p className="mt-0.5 text-muted">
              {canSettle
                ? "All three gates passed. Settlement credits your Tier 1."
                : !sweepValid
                  ? "Waiting on gates 1 and 2."
                  : identity?.pass !== true
                    ? "Waiting on gate 3."
                    : "Fix the claimed loss to continue."}
            </p>
          </div>
          <Button onClick={settle} disabled={!canSettle} data-testid="claim-settle" className="sm:min-w-48">
            Settle the claim
          </Button>
        </Card>
      ) : (
        <Receipt data={receipt} />
      )}
    </div>
  );
}
