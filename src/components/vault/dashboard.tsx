"use client";

import Link from "next/link";
import { ArrowRight, Cog, Store } from "lucide-react";
import {
  INSTANT_TIER2_CAP_BPS,
  LIFETIME_DEPOSIT_MULTIPLE,
  TIER1_SPLIT_BPS,
  TIER1_WITHDRAWAL_FEE_BPS,
  TIER2_DRAW_CAP_BPS,
} from "@/lib/constants";
import { formatBps, formatBpsShort, shareBps } from "@/lib/format";
import { shortHash } from "@/lib/hashing";
import { activeMerchant, useDemo } from "@/lib/demo/store";
import { applyBps } from "@/lib/settlement";
import { Badge, ButtonLink, Card, CardHeader, Money, Row } from "../ui";
import { FundReserve } from "./fund-reserve";
import { Ledger } from "./ledger";
import { VaultSkeleton } from "./skeleton";
import { WithdrawPanel } from "./withdraw-panel";

export function VaultDashboard() {
  const demo = useDemo();
  if (!demo) return <VaultSkeleton />;

  const merchant = activeMerchant(demo);
  const { book } = merchant;
  const total = book.tier1 + book.tier2Contributed;
  const tier1Share = shareBps(book.tier1, total);
  const headroom = Math.max(0, LIFETIME_DEPOSIT_MULTIPLE * book.lifetimeDeposits - book.lifetimeTier2Drawn);

  return (
    <div className="space-y-4" data-testid="vault" data-merchant={merchant.id}>
      <div className="flex flex-wrap items-end justify-between gap-3 pb-2">
        <div>
          <p className="label">
            {merchant.market} · {merchant.trade}
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight" data-testid="merchant-name">
            {merchant.name}
          </h1>
        </div>
        <div className="flex gap-2">
          <ButtonLink href="/vault/register" variant="secondary">
            Register an asset
          </ButtonLink>
          <ButtonLink href="/vault/claim">
            File a claim <ArrowRight className="size-4" aria-hidden />
          </ButtonLink>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            label="Reserve"
            title="Withdrawable now"
            aside={<Badge tone="moss">{formatBps(TIER1_WITHDRAWAL_FEE_BPS)} to withdraw</Badge>}
          />
          <div className="p-5">
            <Money kobo={book.tier1} className="block text-4xl font-medium tracking-tight sm:text-5xl" testId="tier1-balance" />
            <p className="mt-2 max-w-prose text-sm text-muted">
              This is your Tier 1. Take any amount of it out at any moment. No notice, no lock-up, no penalty.
            </p>
            <div className="mt-6">
              <div className="flex h-3 overflow-hidden rounded-full bg-hairline" role="img" aria-label={`Tier 1 is ${formatBps(tier1Share)} of your reserve`}>
                <div className="bg-ink transition-[width] duration-300 ease-paper" style={{ width: `${tier1Share / 100}%` }} />
                <div className="bg-moss transition-[width] duration-300 ease-paper" style={{ width: `${(10_000 - tier1Share) / 100}%` }} />
              </div>
              <dl className="mt-4 grid gap-4 sm:grid-cols-3">
                <div>
                  <dt className="flex items-center gap-1.5 text-sm text-muted">
                    <span className="size-2 rounded-full bg-ink" aria-hidden /> Tier 1 · yours
                  </dt>
                  <dd className="mt-0.5 text-lg">
                    <Money kobo={book.tier1} />
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1.5 text-sm text-muted">
                    <span className="size-2 rounded-full bg-moss" aria-hidden /> Tier 2 · paid into the mutual buffer
                  </dt>
                  <dd className="mt-0.5 text-lg text-moss">
                    <Money kobo={book.tier2Contributed} testId="tier2-balance" />
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-muted">Lifetime deposits</dt>
                  <dd className="mt-0.5 text-lg">
                    <Money kobo={book.lifetimeDeposits} testId="lifetime-deposits" />
                  </dd>
                </div>
              </dl>
              <p className="mt-4 text-xs text-muted">
                Every deposit splits {formatBpsShort(TIER1_SPLIT_BPS)} to Tier 1 and {formatBpsShort(10_000 - TIER1_SPLIT_BPS)} to
                Tier 2 on arrival.
              </p>
            </div>
          </div>
        </Card>

        <WithdrawPanel merchant={merchant} />

        <FundReserve merchant={merchant} />

        <Card>
          <CardHeader label="Mutual buffer" title="The pool behind you" />
          <div className="divide-y divide-hairline px-5 py-2">
            <Row label="Pool balance">
              <Money kobo={demo.pool.balance} testId="pool-balance" />
            </Row>
            <Row label={`One claim draws at most ${formatBpsShort(TIER2_DRAW_CAP_BPS)}`}>
              <Money kobo={applyBps(demo.pool.balance, TIER2_DRAW_CAP_BPS)} />
            </Row>
            <Row label={`Instant at or below ${formatBpsShort(INSTANT_TIER2_CAP_BPS)}`}>
              <Money kobo={applyBps(demo.pool.balance, INSTANT_TIER2_CAP_BPS)} />
            </Row>
            <Row label={`Your lifetime headroom · ${LIFETIME_DEPOSIT_MULTIPLE}× deposits`}>
              <Money kobo={headroom} testId="lifetime-headroom" />
            </Row>
            <Row label="Mutual draws so far">
              <Money kobo={book.lifetimeTier2Drawn} />
            </Row>
          </div>
        </Card>

        <Card>
          <CardHeader
            label="Registered assets"
            title={`${book.assets.length} bound to ${merchant.name}`}
            aside={
              <Link href="/vault/register" className="text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
                Add
              </Link>
            }
          />
          <ul className="divide-y divide-hairline">
            {book.assets.map((asset) => (
              <li key={asset.assetId} className="flex items-start gap-3 px-5 py-3.5">
                {asset.track === "machinery" ? (
                  <Cog className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                ) : (
                  <Store className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{asset.label}</p>
                  <p className="num mt-0.5 truncate text-xs text-muted" title={asset.assetId}>
                    {shortHash(asset.assetId, 10, 6)}
                  </p>
                </div>
                <Money kobo={asset.declaredValue} className="text-sm" />
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Ledger entries={demo.ledger.filter((e) => e.merchantId === merchant.id)} />
    </div>
  );
}
