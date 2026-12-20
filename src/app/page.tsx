import { ArrowRight, CalendarClock, FileX2, HandCoins, ShieldCheck, Smartphone, TimerOff, Wallet, Zap } from "lucide-react";
import { Footer, TopBar } from "@/components/site/top-bar";
import { SplitSimulator } from "@/components/split-simulator";
import { Badge, ButtonLink, Card, ICON, MetricRow } from "@/components/ui/primitives";
import { seedState } from "@/lib/demo/seed";
import { Reveal } from "@/components/motion/reveal";
import { stagger } from "@/components/motion/stagger";
import {
  INSTANT_TIER2_CAP_BPS,
  LIFETIME_DEPOSIT_MULTIPLE,
  PROTOCOL_SETTLEMENT_FEE_BPS,
  SEED_POOL_KOBO,
  SWEEP_DURATION_MS,
  TIER1_SPLIT_BPS,
  TIER1_WITHDRAWAL_FEE_BPS,
  TIER2_DRAW_CAP_BPS,
} from "@/lib/constants";
import { formatBps, formatBpsShort, formatMoney, nairaToKobo } from "@/lib/format";

const tier2Bps = 10_000 - TIER1_SPLIT_BPS;
const seeded = seedState();

const assurances = [
  { icon: Wallet, label: `${formatBpsShort(TIER1_SPLIT_BPS)} stays yours` },
  { icon: Zap, label: `${formatBps(TIER1_WITHDRAWAL_FEE_BPS)} to withdraw` },
  { icon: Smartphone, label: "Evidence from your own phone" },
  { icon: ShieldCheck, label: "No signup to try it" },
];

const problems = [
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
  {
    icon: TimerOff,
    title: "Saving alone arrives too late.",
    body: "A savings box covers a loss only once it is big enough. The generator rarely waits. A small mutual share covers the gap until it is.",
  },
];

const steps = [
  {
    title: "Deposit",
    body: `Every naira splits on arrival: ${formatBpsShort(TIER1_SPLIT_BPS)} to your own Tier 1, ${formatBpsShort(tier2Bps)} to the mutual buffer. Tier 1 withdraws at ${formatBps(TIER1_WITHDRAWAL_FEE_BPS)}, any day.`,
  },
  {
    title: "Register",
    body: "The camera reads the machine's serial plate, or GPS binds a shop's H3 cell to its prepaid meter. The identity is a keccak256 hash that a claim must reproduce exactly.",
  },
  {
    title: "Sweep",
    body: `A ${SWEEP_DURATION_MS / 1000}-second sweep on your own phone. Handheld tremor, motion parallax and identity are checked on the device. Each refusal names the number that failed.`,
  },
  {
    title: "Settle",
    body: `Your Tier 1 pays first, free. The pool tops up the rest, capped at ${formatBpsShort(TIER2_DRAW_CAP_BPS)} of the pool and ${LIFETIME_DEPOSIT_MULTIPLE}× your lifetime deposits. The ${formatBps(PROTOCOL_SETTLEMENT_FEE_BPS)} fee touches only that top-up.`,
  },
];

const strip = [
  { label: "Mutual pool · seeded demo", value: formatMoney(SEED_POOL_KOBO) },
  { label: "Tier 1 withdrawal", value: formatBps(TIER1_WITHDRAWAL_FEE_BPS) },
  { label: "Settlement fee · Tier 2 only", value: formatBps(PROTOCOL_SETTLEMENT_FEE_BPS) },
  { label: "One claim's pool draw", value: `≤ ${formatBpsShort(TIER2_DRAW_CAP_BPS)}` },
  { label: "Settles instantly", value: `≤ ${formatBpsShort(INSTANT_TIER2_CAP_BPS)}` },
  { label: "Lifetime mutual draws", value: `${LIFETIME_DEPOSIT_MULTIPLE}× deposits` },
];

export default function Home() {
  return (
    <>
      <TopBar />
      <main className="flex-1">
        {/* Hero: the claim left, the reserve-sizing calculator right. */}
        <section className="mx-auto grid max-w-[1180px] gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
          <div>
            <p className="eyebrow enter" style={stagger(0)}>
              Tèmi · Yorùbá for “mine”
            </p>
            <h1 style={stagger(1)} className="enter mt-4 max-w-[15ch] text-[38px] leading-[1.04] font-semibold tracking-[-0.04em] sm:text-[52px] lg:text-[58px]">
              Self-insurance for people who hate losing money.
            </h1>
            <p style={stagger(2)} className="enter mt-6 max-w-[52ch] text-[15px] leading-relaxed text-slate-strong sm:text-[16px]">
              A premium is money handed to someone else, and it is gone whether or not a loss ever comes. Tèmi keeps{" "}
              {formatBpsShort(TIER1_SPLIT_BPS)} of every deposit as your own reserve, withdrawable any day at no cost, and pools{" "}
              {formatBpsShort(tier2Bps)} to cover a loss that arrives before you have saved for it.
            </p>
            <div style={stagger(3)} className="enter mt-8 flex flex-wrap gap-2">
              <ButtonLink href="/vault">
                Open the vault <ArrowRight {...ICON} aria-hidden />
              </ButtonLink>
              <ButtonLink href="/whitepaper" variant="outline">
                Read the mechanism
              </ButtonLink>
            </div>
            <p style={stagger(3)} className="enter mt-3 text-[11.5px] text-slate-strong">Two merchants are already set up for you. Nothing to sign up for.</p>
            <ul style={stagger(4)} className="enter mt-8 flex flex-wrap gap-x-6 gap-y-2.5 border-t border-hairline pt-5">
              {assurances.map(({ icon: Icon, label }) => (
                <li key={label} className="flex items-center gap-1.5 text-[12px] text-slate-strong">
                  <Icon {...ICON} size={13} className="text-moss" aria-hidden />
                  {label}
                </li>
              ))}
            </ul>
          </div>
          <div style={stagger(2)} className="enter self-start">
            <SplitSimulator />
          </div>
        </section>

        {/* The figures the product runs on. */}
        <section className="border-y border-hairline">
          <div className="mx-auto grid max-w-[1180px] grid-cols-2 gap-x-6 gap-y-4 px-5 py-6 sm:grid-cols-3 sm:px-8 lg:grid-cols-6">
            {strip.map((s, i) => (
              <Reveal key={s.label} index={i} className="min-w-0">
                <p className="eyebrow">{s.label}</p>
                <p className="tabular mt-1 text-[15px] font-medium">{s.value}</p>
              </Reveal>
            ))}
          </div>
        </section>

        {/* The problem. */}
        <section className="mx-auto max-w-[1180px] px-5 py-14 sm:px-8 sm:py-20">
          <Reveal>
          <p className="eyebrow">The problem</p>
          <h2 className="mt-3 max-w-[30ch] text-[26px] leading-[1.16] font-semibold tracking-[-0.03em] sm:text-[32px]">
            A trader in Balogun Market owns a generator worth <span className="tabular">{formatMoney(nairaToKobo(3_500_000))}</span>. It is
            the business.
          </h2>
          <p className="mt-3 max-w-[54ch] text-[14px] leading-relaxed text-slate-strong">
            The same is true of a seamstress&rsquo;s machine, and of the shop itself. Commercial cover fails all of them the same
            four ways.
          </p>
          </Reveal>
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {problems.map(({ icon: Icon, title, body }, i) => (
              <Reveal key={title} index={i % 2}>
                <Card className="h-full p-5 sm:p-7">
                  <Icon {...ICON} className="text-rust" aria-hidden />
                  <h3 className="mt-3 text-[15px] font-semibold tracking-[-0.02em]">{title}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-slate-strong">{body}</p>
                </Card>
              </Reveal>
            ))}
          </div>
        </section>

        {/* How it works. */}
        <section className="border-t border-hairline bg-paper-raised">
          <div className="mx-auto max-w-[1180px] px-5 py-14 sm:px-8 sm:py-20">
            <Reveal>
            <p className="eyebrow">How it works</p>
            <h2 className="mt-3 max-w-[30ch] text-[26px] leading-[1.16] font-semibold tracking-[-0.03em] sm:text-[32px]">
              One rule separates a reserve from a premium.
            </h2>
            <p className="mt-3 max-w-[62ch] text-[14px] leading-relaxed text-slate-strong">
              The settlement fee is charged only on what a claim draws from the mutual pool. If your own Tier 1 covers the
              loss, the claim costs {formatMoney(0)}. Tèmi holds the funds; what makes it a reserve is that the money stays
              yours, withdrawable on demand at zero fee.
            </p>
            </Reveal>
            <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((step, i) => (
                <Reveal as="li" key={step.title} index={i} className="rounded-card border border-hairline bg-card p-5">
                  <p className="tabular text-[12px] text-slate-soft">{String(i + 1).padStart(2, "0")}</p>
                  <h3 className="mt-2 text-[15px] font-semibold tracking-[-0.02em]">{step.title}</h3>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-strong">{step.body}</p>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        {/* Closing: the copy names two merchants, so the right half shows them. */}
        <section className="border-t border-hairline">
          <div className="mx-auto grid max-w-[1180px] gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-14">
            <Reveal className="max-w-[46ch]">
              <Badge tone="ochre">Paystack test mode · no real money</Badge>
              <h2 className="mt-4 text-[26px] leading-[1.16] font-semibold tracking-[-0.03em] sm:text-[32px]">
                Try it as Mama Tunde or Chidi.
              </h2>
              <p className="mt-3 text-[14px] leading-relaxed text-slate-strong">
                Withdraw, fund, register a machine and file a claim. Every figure on screen comes from the same arithmetic.
              </p>
              <ButtonLink href="/vault" className="mt-6">
                Open the vault <ArrowRight {...ICON} aria-hidden />
              </ButtonLink>
            </Reveal>
            <ul className="grid gap-3 sm:grid-cols-2">
              {Object.values(seeded.merchants).map((m, i) => (
                <Reveal as="li" key={m.id} index={i + 1}>
                  <Card className="p-5">
                    <p className="eyebrow">
                      {m.market} · {m.trade}
                    </p>
                    <h3 className="mt-1 text-[15px] font-semibold tracking-[-0.02em]">{m.name}</h3>
                    <div className="mt-3 border-t border-hairline pt-1.5">
                      <MetricRow label="Tier 1 · yours" value={formatMoney(m.book.tier1)} />
                      <MetricRow label="Tier 2 · mutual" value={formatMoney(m.book.tier2Contributed)} tone="moss" />
                      {m.book.assets.map((a) => (
                        <MetricRow key={a.assetId} label={a.label} value={formatMoney(a.declaredValue)} />
                      ))}
                    </div>
                  </Card>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
