import { ArrowRight, CalendarClock, FileX2, HandCoins, Hand, Layers3, Fingerprint } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { SplitSimulator } from "@/components/split-simulator";
import { Badge, ButtonLink, Card, Money } from "@/components/ui";
import {
  INSTANT_TIER2_CAP_BPS,
  JITTER_SCALE,
  LIFETIME_DEPOSIT_MULTIPLE,
  MIN_JITTER_VARIANCE,
  MIN_PARALLAX_SCORE,
  PARALLAX_SCALE,
  PROTOCOL_SETTLEMENT_FEE_BPS,
  TIER1_SPLIT_BPS,
  TIER1_WITHDRAWAL_FEE_BPS,
  TIER2_DRAW_CAP_BPS,
  H3_RES10_CELL_AREA_M2,
  SWEEP_DURATION_MS,
} from "@/lib/constants";
import { formatBps, formatBpsShort, nairaToKobo } from "@/lib/format";
import { JURISDICTIONS, NOT_PILOTED_BADGE } from "@/lib/regions";
import { settlementFee, splitDeposit } from "@/lib/settlement";

const exampleDeposit = nairaToKobo(100_000);
const exampleSplit = splitDeposit(exampleDeposit);

const failures = [
  {
    icon: HandCoins,
    title: "The premium is sunk.",
    body: "Money paid to an insurer is gone whether or not anything breaks. On thin working capital, that is cash that could have restocked the shelf.",
  },
  {
    icon: CalendarClock,
    title: "Adjustment takes eight to twelve weeks.",
    body: "A generator that dies on Monday stops the stall on Monday. The business needs money in days, not after a loss adjuster's visit next quarter.",
  },
  {
    icon: FileX2,
    title: "Underwriting wants paper.",
    body: "Audited accounts, receipts, a registered address. Most of Balogun Market runs on memory, a notebook and the trust of the next stall.",
  },
];

export default function Home() {
  const tier2Bps = 10_000 - TIER1_SPLIT_BPS;
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl gap-10 px-4 pt-14 pb-16 sm:px-6 lg:grid-cols-[1.25fr_1fr] lg:gap-14 lg:pt-20">
          <div>
            <p className="label">Tèmi · Yorùbá for “mine”</p>
            <h1 className="mt-4 max-w-[16ch] text-[2.6rem] leading-[1.04] font-semibold tracking-[-0.035em] text-ink sm:text-6xl">
              Self-insurance for people who hate losing money.
            </h1>
            <p className="mt-6 max-w-[58ch] text-[17px] leading-7 text-muted">
              A premium is money handed to someone else, and it is gone whether or not a loss ever comes. For a
              business living on thin working capital, turning liquid cash into a non-refundable premium is itself the
              risk. Tèmi keeps {formatBpsShort(TIER1_SPLIT_BPS)} of every deposit as your own reserve, withdrawable any
              day at no cost, and pools {formatBpsShort(tier2Bps)} to cover a loss that arrives before you have saved
              for it.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/vault" className="h-11 px-5">
                Open the vault <ArrowRight className="size-4" aria-hidden />
              </ButtonLink>
              <ButtonLink href="#simulator" variant="secondary" className="h-11 px-5">
                Try the split
              </ButtonLink>
            </div>
            <p className="mt-5 text-sm text-muted">No signup. Two merchants are already set up for you to try.</p>
          </div>

          <Card className="self-start" aria-label="How a deposit splits">
            <div className="border-b border-hairline px-5 py-4">
              <p className="label">A deposit arrives</p>
              <Money kobo={exampleDeposit} className="mt-1 block text-3xl font-medium tracking-tight" />
            </div>
            <div className="divide-y divide-hairline">
              <div className="px-5 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <span className="size-2 rounded-full bg-ink" aria-hidden /> Tier 1 · {formatBpsShort(TIER1_SPLIT_BPS)}
                  </p>
                  <Money kobo={exampleSplit.tier1} className="text-lg font-medium" />
                </div>
                <p className="mt-1.5 text-sm leading-6 text-muted">
                  Yours. Withdraw any amount, any moment, with no notice and no lock-up. The fee is{" "}
                  <span className="num text-ink">{formatBps(TIER1_WITHDRAWAL_FEE_BPS)}</span>.
                </p>
              </div>
              <div className="px-5 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <span className="size-2 rounded-full bg-moss" aria-hidden /> Tier 2 · {formatBpsShort(tier2Bps)}
                  </p>
                  <Money kobo={exampleSplit.tier2} className="text-lg font-medium text-moss" />
                </div>
                <p className="mt-1.5 text-sm leading-6 text-muted">
                  A mutual buffer pooled across merchants. It covers a loss that lands before your own reserve is
                  big enough.
                </p>
              </div>
              <div className="bg-paper/60 px-5 py-4 text-sm leading-6 text-muted">
                The <span className="num text-ink">{formatBps(PROTOCOL_SETTLEMENT_FEE_BPS)}</span> settlement fee applies
                to a Tier 2 draw and nothing else. A loss your own Tier 1 covers costs{" "}
                <Money kobo={settlementFee(0)} className="text-ink" />.
              </div>
            </div>
          </Card>
        </section>

        {/* The problem */}
        <section className="border-y border-hairline bg-surface/60">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="max-w-2xl">
              <p className="label">The problem</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight">
                A trader in Balogun Market owns a generator worth <Money kobo={nairaToKobo(3_500_000)} />. It is the
                business.
              </h2>
              <p className="mt-4 text-muted">Commercial cover fails that trader three ways.</p>
            </div>
            <div className="mt-10 grid gap-px overflow-hidden rounded-card border border-hairline bg-hairline md:grid-cols-3">
              {failures.map(({ icon: Icon, title, body }) => (
                <div key={title} className="bg-surface p-6">
                  <Icon className="size-5 text-rust" aria-hidden />
                  <h3 className="mt-4 font-semibold tracking-tight">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* The rule */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:items-start">
            <div>
              <p className="label">The inversion</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight">One rule separates a reserve from a premium.</h2>
              <p className="mt-4 leading-7 text-muted">
                The settlement fee is charged only on what a claim draws from the mutual pool. If your own Tier 1 covers
                the whole loss, the pool is untouched and the claim costs nothing at all. The{" "}
                {formatBpsShort(TIER1_SPLIT_BPS)} never stops being yours.
              </p>
              <p className="mt-4 leading-7 text-muted">
                Tèmi holds the funds. What makes it a reserve is that the money is yours, withdrawable on demand at zero
                fee, and that release is driven by verified evidence from your own phone rather than an adjuster’s
                judgement weeks later.
              </p>
            </div>
            <Card className="p-5 sm:p-6" aria-label="The solvency invariant">
              <p className="label">The solvency invariant</p>
              <p className="num mt-3 overflow-x-auto rounded-control border border-hairline bg-paper px-4 py-3 text-[13px] leading-6 whitespace-nowrap">
                payout = tier1Draw + min(remainingLoss, {formatBpsShort(TIER2_DRAW_CAP_BPS)} × pool,{" "}
                {LIFETIME_DEPOSIT_MULTIPLE} × lifetimeDeposits − lifetimeTier2Drawn, pool)
              </p>
              <dl className="mt-4 divide-y divide-hairline text-sm">
                {[
                  ["Tier 1 withdrawal", formatBps(TIER1_WITHDRAWAL_FEE_BPS), "Always. Partial, full or repeated."],
                  ["Settlement fee", formatBps(PROTOCOL_SETTLEMENT_FEE_BPS), "On the Tier 2 draw only."],
                  ["One claim's pool draw", formatBpsShort(TIER2_DRAW_CAP_BPS), "At most this share of the pool."],
                  ["Instant settlement", `≤ ${formatBpsShort(INSTANT_TIER2_CAP_BPS)}`, "Mutual draws this size clear at once."],
                  [
                    "Lifetime mutual draws",
                    `${LIFETIME_DEPOSIT_MULTIPLE}×`,
                    "Of lifetime deposits, counted across every claim and every asset.",
                  ],
                ].map(([k, v, note]) => (
                  <div key={k} className="grid grid-cols-[1fr_auto] gap-x-4 py-2.5">
                    <dt className="text-ink">{k}</dt>
                    <dd className="num text-right font-medium">{v}</dd>
                    <p className="col-span-2 text-xs text-muted">{note}</p>
                  </div>
                ))}
              </dl>
            </Card>
          </div>
        </section>

        {/* Simulator */}
        <section id="simulator" className="scroll-mt-20 border-t border-hairline bg-surface/60">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="mb-8 max-w-2xl">
              <p className="label">Simulator</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight">Size a reserve for the thing your business runs on.</h2>
            </div>
            <SplitSimulator />
          </div>
        </section>

        {/* Gates */}
        <section id="gates" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl">
            <p className="label">Evidence, not an adjuster</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight">
              A {SWEEP_DURATION_MS / 1000}-second sweep on your own phone releases the money.
            </h2>
            <p className="mt-4 leading-7 text-muted">
              Three gates run on the merchant’s hardware. Nothing uploads. Each refusal is named, with the number that
              failed it.
            </p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            <Card className="p-6">
              <Hand className="size-5 text-steel" aria-hidden />
              <h3 className="mt-4 font-semibold">Handheld tremor</h3>
              <p className="mt-2 text-sm leading-6 text-muted">
                A phone in a hand shakes. A phone propped on a table does not. Sigma of the accelerometer must reach{" "}
                <span className="num text-ink">{(MIN_JITTER_VARIANCE / JITTER_SCALE).toFixed(2)}</span>.
              </p>
              <p className="num mt-4 text-xs text-rust">TremorAttestationFailed(14, {MIN_JITTER_VARIANCE})</p>
            </Card>
            <Card className="p-6">
              <Layers3 className="size-5 text-steel" aria-hidden />
              <h3 className="mt-4 font-semibold">Motion parallax</h3>
              <p className="mt-2 text-sm leading-6 text-muted">
                In a real room, near things sweep past faster than far things. A photo or a screen has no depth. The
                score must reach{" "}
                <span className="num text-ink">
                  {MIN_PARALLAX_SCORE}/{PARALLAX_SCALE}
                </span>
                .
              </p>
              <p className="num mt-4 text-xs text-rust">ParallaxAttestationFailed(455, {MIN_PARALLAX_SCORE})</p>
            </Card>
            <Card className="p-6">
              <Fingerprint className="size-5 text-steel" aria-hidden />
              <h3 className="mt-4 font-semibold">Identity</h3>
              <p className="mt-2 text-sm leading-6 text-muted">
                Machinery re-reads its serial plate and must hash to the registered asset exactly. A shop must stand in
                the same H3 cell, about <span className="num text-ink">{H3_RES10_CELL_AREA_M2.toLocaleString("en-US")} m²</span>.
              </p>
              <p className="num mt-4 text-xs text-rust">SpatialLockFailed(registered, observed)</p>
            </Card>
          </div>
        </section>

        {/* Regions */}
        <section className="border-t border-hairline bg-surface/60">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="max-w-2xl">
              <p className="label">Regions</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight">Piloting in Nigeria.</h2>
            </div>
            <div className="mt-8 overflow-x-auto rounded-card border border-hairline bg-surface">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-hairline">
                  <tr className="label">
                    <th className="px-5 py-3 font-medium">Jurisdiction</th>
                    <th className="px-5 py-3 font-medium">Dial code</th>
                    <th className="px-5 py-3 font-medium">National number</th>
                    <th className="px-5 py-3 font-medium">Currency</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {JURISDICTIONS.map((j) => (
                    <tr key={j.code}>
                      <td className="px-5 py-3 font-medium">{j.name}</td>
                      <td className="num px-5 py-3">{j.dialCode}</td>
                      <td className="num px-5 py-3">{j.nationalLength} digits exactly</td>
                      <td className="num px-5 py-3">{j.currency}</td>
                      <td className="px-5 py-3">
                        {j.status === "pilot" ? <Badge tone="moss">pilot</Badge> : <Badge tone="ochre">{NOT_PILOTED_BADGE}</Badge>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
