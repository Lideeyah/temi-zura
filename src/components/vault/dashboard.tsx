"use client";

import { useCallback, useState, type ReactNode } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Cog, Plus, Store } from "lucide-react";
import {
  INSTANT_TIER2_CAP_BPS,
  LIFETIME_DEPOSIT_MULTIPLE,
  TIER1_SPLIT_BPS,
  TIER1_WITHDRAWAL_FEE_BPS,
  TIER2_DRAW_CAP_BPS,
} from "@/lib/constants";
import { formatBps, formatBpsShort, formatMoney, formatTimestamp, shareBps } from "@/lib/format";
import { shortHash } from "@/lib/hashing";
import { activeMerchant, useDemo } from "@/lib/demo/store";
import type { RegisteredAsset } from "@/lib/demo/seed";
import { applyBps } from "@/lib/settlement";
import { CountUpMoney } from "../motion/count-up";
import { stagger } from "../motion/stagger";
import { Badge, Button, Card, cx, ICON, MetricRow, Modal, Money, StatusDot } from "../ui/primitives";
import { ClaimView } from "../claim/claim-view";
import { RegisterView } from "../register/register-view";
import { FundReserve } from "./fund-reserve";
import { Ledger } from "./ledger";
import { VaultSkeleton } from "./skeleton";
import { WithdrawPanel } from "./withdraw-panel";

type Sheet = "deposit" | "withdraw" | "register" | "claim" | null;

function Tile({
  eyebrow,
  title,
  aside,
  children,
  className,
  index = 0,
}: {
  eyebrow: string;
  title: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  index?: number;
}) {
  return (
    <Card className={cx("enter", className)} style={stagger(index)}>
      <div className="p-5 sm:p-7">
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="eyebrow">{eyebrow}</p>
            <h2 className="mt-1 text-[15px] font-semibold tracking-[-0.02em]">{title}</h2>
          </div>
          {aside ? <div className="shrink-0">{aside}</div> : null}
        </header>
        <div className="mt-4">{children}</div>
      </div>
    </Card>
  );
}

export function VaultDashboard() {
  const demo = useDemo();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [claimBusy, setClaimBusy] = useState(false);
  const close = useCallback(() => setSheet(null), []);

  if (!demo) return <VaultSkeleton />;

  const merchant = activeMerchant(demo);
  const { book } = merchant;
  const total = book.tier1 + book.tier2Contributed;
  const tier1Share = shareBps(book.tier1, total);
  const headroom = Math.max(0, LIFETIME_DEPOSIT_MULTIPLE * book.lifetimeDeposits - book.lifetimeTier2Drawn);
  const entries = demo.ledger.filter((e) => e.merchantId === merchant.id);
  const pending = entries.filter((e) => e.kind === "settlement" && e.status === "pending");

  return (
    <div className="space-y-3" data-testid="vault" data-merchant={merchant.id}>
      <section className="pb-5">
        <p className="eyebrow enter" key={`m-${merchant.id}`}>
          {merchant.market} · {merchant.trade}
        </p>
        <h1 key={`n-${merchant.id}`} style={stagger(1)} className="enter mt-1 text-[26px] font-semibold tracking-[-0.03em] sm:text-[30px]" data-testid="merchant-name">
          {merchant.name}
        </h1>
      </section>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start">
        <Tile
          eyebrow="Dual reserve"
          title="Withdrawable now"
          aside={<Badge tone="moss">{formatBps(TIER1_WITHDRAWAL_FEE_BPS)} to withdraw</Badge>}
          className="lg:col-span-2"
          index={1}
        >
          <div className="grid gap-8 sm:grid-cols-[1.15fr_1fr]">
            <div>
              <p className="eyebrow">Tier 1 · yours</p>
              <span className="mt-1 block text-[38px] leading-none font-medium tracking-[-0.03em] sm:text-[44px]">
                <CountUpMoney kobo={book.tier1} fromZero duration={900} testId="tier1-balance" />
              </span>
              <p className="mt-3 max-w-[46ch] text-[12.5px] leading-snug text-slate-strong">
                Take any amount out at any moment. No notice, no lock-up, no penalty.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button onClick={() => setSheet("deposit")} data-testid="open-deposit">
                  <ArrowDownToLine {...ICON} aria-hidden /> Deposit
                </Button>
                <Button variant="outline" onClick={() => setSheet("withdraw")} data-testid="open-withdraw">
                  <ArrowUpFromLine {...ICON} aria-hidden /> Withdraw
                </Button>
              </div>
            </div>
            <div>
              <p className="eyebrow">Reserve composition</p>
              <div
                className="draw mt-3 flex h-1.5 overflow-hidden rounded-dot bg-hairline"
                style={stagger(3)}
                role="img"
                aria-label={`Tier 1 is ${formatBps(tier1Share)} of your reserve`}
              >
                <div className="bg-ink transition-[width] duration-700 ease-[var(--ease-settle)]" style={{ width: `${tier1Share / 100}%` }} />
                <div className="bg-moss transition-[width] duration-700 ease-[var(--ease-settle)]" style={{ width: `${(10_000 - tier1Share) / 100}%` }} />
              </div>
              <div className="mt-3">
                <MetricRow
                  label={
                    <span className="flex items-center gap-1.5">
                      <span className="inline-block size-1.5 rounded-dot bg-ink" aria-hidden /> Tier 1 · yours
                    </span>
                  }
                  value={formatMoney(book.tier1)}
                />
                <MetricRow
                  label={
                    <span className="flex items-center gap-1.5">
                      <StatusDot tone="moss" /> Tier 2 · paid into the mutual buffer
                    </span>
                  }
                  value={<span data-testid="tier2-balance">{formatMoney(book.tier2Contributed)}</span>}
                  tone="moss"
                />
                <MetricRow
                  label="Lifetime deposits"
                  value={<span data-testid="lifetime-deposits">{formatMoney(book.lifetimeDeposits)}</span>}
                />
                <MetricRow
                  label="Split on every deposit"
                  value={`${formatBpsShort(TIER1_SPLIT_BPS)} / ${formatBpsShort(10_000 - TIER1_SPLIT_BPS)}`}
                />
              </div>
            </div>
          </div>
        </Tile>

        <Tile eyebrow="Rapid response" title="Report a loss" index={2}>
          <MetricRow label="Mutual pool" value={<span data-testid="pool-balance">{formatMoney(demo.pool.balance)}</span>} />
          <MetricRow
            label={`One claim draws at most ${formatBpsShort(TIER2_DRAW_CAP_BPS)}`}
            value={formatMoney(applyBps(demo.pool.balance, TIER2_DRAW_CAP_BPS))}
          />
          <MetricRow
            label={`Instant at or below ${formatBpsShort(INSTANT_TIER2_CAP_BPS)}`}
            value={formatMoney(applyBps(demo.pool.balance, INSTANT_TIER2_CAP_BPS))}
          />
          <MetricRow
            label={`Your lifetime headroom · ${LIFETIME_DEPOSIT_MULTIPLE}× deposits`}
            value={<span data-testid="lifetime-headroom">{formatMoney(headroom)}</span>}
          />
          <MetricRow label="Mutual draws so far" value={formatMoney(book.lifetimeTier2Drawn)} />
          <div className="mt-5">
            <Button
              block
              onClick={() => setSheet("claim")}
              disabled={book.assets.length === 0}
              disabledReason="Register an asset first. A claim must reproduce a registered identity."
              data-testid="open-claim"
            >
              Report a loss
            </Button>
          </div>
        </Tile>

        <Tile
          eyebrow="Registered assets"
          title={`${book.assets.length} registered`}
          index={3}
          aside={
            <Button variant="outline" className="px-3" onClick={() => setSheet("register")} data-testid="open-register">
              <Plus {...ICON} aria-hidden /> Register
            </Button>
          }
        >
          {book.assets.length === 0 ? (
            <div className="ruled rounded-control border border-hairline px-4 py-8 text-center text-[12.5px] text-slate-strong">
              Nothing registered yet.
            </div>
          ) : (
            <ul className="space-y-2">
              {book.assets.map((asset) => (
                <AssetCard key={asset.assetId} asset={asset} />
              ))}
            </ul>
          )}
        </Tile>

        {pending.length > 0 ? (
          <Tile eyebrow="Pending claims" title={`${pending.length} awaiting review`} className="lg:col-span-2" index={4}>
            <ul className="divide-y divide-hairline">
              {pending.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-4 py-2.5">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-[12px] font-medium">
                      <StatusDot tone="ochre" /> {p.title}
                    </p>
                    {p.detail ? <p className="mt-0.5 text-[11px] leading-snug text-slate-strong">{p.detail}</p> : null}
                  </div>
                  <span className="tabular shrink-0 text-[11px] text-slate-soft">{formatTimestamp(p.at)}</span>
                </li>
              ))}
            </ul>
          </Tile>
        ) : null}
      </div>

      <div className="enter" style={stagger(4)}>
        <Ledger entries={entries} />
      </div>

      <Modal open={sheet === "deposit"} onClose={close} eyebrow="Deposit" title="Fund your reserve" testId="sheet-deposit">
        <FundReserve merchant={merchant} />
      </Modal>
      <Modal open={sheet === "withdraw"} onClose={close} eyebrow="Withdraw" title="Take your Tier 1 out" testId="sheet-withdraw">
        <WithdrawPanel merchant={merchant} />
      </Modal>
      <Modal
        open={sheet === "register"}
        onClose={close}
        eyebrow={`Register an asset · ${merchant.name}`}
        title="Bind the thing your business runs on"
        size="lg"
        testId="sheet-register"
      >
        <RegisterView />
      </Modal>
      <Modal
        open={sheet === "claim"}
        onClose={close}
        eyebrow={`Report a loss · ${merchant.name}`}
        title="Prove the loss on your own hardware"
        size="xl"
        dismissable={!claimBusy}
        testId="sheet-claim"
      >
        <ClaimView onBusyChange={setClaimBusy} />
      </Modal>
    </div>
  );
}

function AssetCard({ asset }: { asset: RegisteredAsset }) {
  const Icon = asset.track === "machinery" ? Cog : Store;
  return (
    <li className="enter rounded-control border border-hairline bg-paper-raised px-3.5 py-3">
      <div className="flex items-start gap-3">
        <Icon {...ICON} className="mt-0.5 shrink-0 text-slate-strong" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="truncate text-[12.5px] font-medium">{asset.label}</p>
            <Money kobo={asset.declaredValue} className="shrink-0 text-[11.5px]" />
          </div>
          <div className="mt-2 border-t border-hairline pt-1">
            {asset.track === "machinery" ? (
              <>
                <MetricRow label="Bound by" value="serial plate" />
                {asset.serial ? <MetricRow label="Serial" value={asset.serial} /> : null}
              </>
            ) : (
              <>
                <MetricRow label="Bound by" value="H3 cell and meter" />
                {asset.h3Index ? <MetricRow label="H3 cell" value={asset.h3Index} /> : null}
                {asset.meterNumber ? <MetricRow label="Meter" value={asset.meterNumber} /> : null}
                {asset.fixAccuracy !== undefined ? <MetricRow label="Fix at registration" value={`±${asset.fixAccuracy} m`} /> : null}
              </>
            )}
            <MetricRow label="Registered" value={formatTimestamp(asset.registeredAt)} />
            <MetricRow label="Asset id" value={shortHash(asset.assetId, 10, 6)} title={asset.assetId} />
          </div>
        </div>
      </div>
    </li>
  );
}
