import { DEPOSIT_WINDOW_MINUTES } from "@/lib/rail/charge";
import type { Metadata } from "next";
import { Footer, TopBar } from "@/components/site/top-bar";
import { Code, H3, P, Section } from "@/components/whitepaper/prose";
import { Badge, Card } from "@/components/ui/primitives";
import {
  H3_RES10_CELL_AREA_M2,
  H3_RESOLUTION,
  INSTANT_TIER2_CAP_BPS,
  LIFETIME_DEPOSIT_MULTIPLE,
  MAX_FIX_ACCURACY_M,
  MIN_JITTER_VARIANCE,
  MIN_PARALLAX_SCORE,
  PROTOCOL_SETTLEMENT_FEE_BPS,
  SWEEP_DURATION_MS,
  TARGET_RESERVE_MOVABLE_BPS,
  TARGET_RESERVE_PROPERTY_BPS,
  TIER1_SPLIT_BPS,
  TIER1_WITHDRAWAL_FEE_BPS,
  TIER2_DRAW_CAP_BPS,
} from "@/lib/constants";
import { formatBps, formatBpsShort } from "@/lib/format";
import { CONFUSION_SETS } from "@/lib/plate";
import { JURISDICTIONS, NOT_PILOTED_BADGE } from "@/lib/regions";
import {
  GYRO_SATURATION_DEG,
  MOTION_SATURATION,
  PARALLAX_WEIGHTS,
  REFERENCE_PARALLAX,
  REFERENCE_TREMOR,
  REPLAY_DISCLOSURE,
  STRUCTURAL_HALF_POINT,
} from "@/lib/sweep";

export const metadata: Metadata = { title: "Whitepaper · Tèmi" };

export default function Whitepaper() {
  const tier2 = 10_000 - TIER1_SPLIT_BPS;
  return (
    <>
      <TopBar />
      <main className="mx-auto w-full max-w-[1180px] flex-1 px-5 py-14 sm:px-8 sm:py-20">
        <p className="eyebrow">Whitepaper</p>
        <h1 className="mt-3 max-w-[22ch] text-[32px] leading-[1.1] font-semibold tracking-[-0.035em] sm:text-[44px]">
          The mechanism, with every number in it.
        </h1>
        <p className="mt-4 max-w-[62ch] text-[14.5px] leading-[1.72] text-slate-strong">
          Every figure on this page is read from the same constants module the vault runs on, so this page and the product
          cannot disagree.
        </p>

        <div className="mt-12 space-y-12">
          <Section index={1} title="The split">
            <P>
              Each deposit splits on arrival: {formatBpsShort(TIER1_SPLIT_BPS)} to Tier 1, the merchant’s own reserve, and{" "}
              {formatBpsShort(tier2)} to Tier 2, a mutual buffer pooled across merchants. Tier 1 is withdrawable at any moment,
              partially or in full, at {formatBps(TIER1_WITHDRAWAL_FEE_BPS)}. There is no notice period, no lock-up and no exit
              charge.
            </P>
            <P>
              Tèmi holds the funds. What makes it a reserve rather than a premium is that the Tier 1 money never stops being the
              merchant’s, and that release on a loss is driven by evidence the merchant’s own phone produces.
            </P>
            <Code>{`TIER1_SPLIT_BPS             = ${TIER1_SPLIT_BPS}
TIER1 withdrawal fee        = ${formatBps(TIER1_WITHDRAWAL_FEE_BPS)}
TARGET_RESERVE_MOVABLE_BPS  = ${TARGET_RESERVE_MOVABLE_BPS}   machinery fails whole
TARGET_RESERVE_PROPERTY_BPS = ${TARGET_RESERVE_PROPERTY_BPS}   shop damage is usually partial`}</Code>
          </Section>

          <Section index={2} title="The solvency invariant">
            <P>
              A claim draws first from the merchant’s own Tier 1, free. The remainder may be topped up from the pool, bounded by
              four terms at once. The lifetime term is cumulative per merchant across every claim and every asset, so no sequence
              of claims can drain more than {LIFETIME_DEPOSIT_MULTIPLE}× what a merchant has ever paid in.
            </P>
            <Code>{`tier1Draw = min(claimedLoss, tier1)
tier2Draw = min(claimedLoss − tier1Draw,
                ${formatBpsShort(TIER2_DRAW_CAP_BPS)} × pool,
                ${LIFETIME_DEPOSIT_MULTIPLE} × lifetimeDeposits − lifetimeTier2Drawn,
                pool)
payout    = tier1Draw + tier2Draw
fee       = ${formatBps(PROTOCOL_SETTLEMENT_FEE_BPS)} × tier2Draw          nothing on tier1Draw
instant   = tier2Draw ≤ ${formatBpsShort(INSTANT_TIER2_CAP_BPS)} × pool`}</Code>
            <P>
              All arithmetic is integer kobo. Basis-point products go through BigInt and round down, so a fee is never rounded
              in the protocol’s favour.
            </P>
          </Section>

          <Section index={3} title="Gate 1 · tremor">
            <P>
              A phone in a hand shakes; a phone propped on a table does not. The standard deviation of accelerometer gravity
              magnitude over the {SWEEP_DURATION_MS / 1000}-second sweep, scaled by 10⁴, must reach {MIN_JITTER_VARIANCE}.
            </P>
            <ReferenceTable
              rows={REFERENCE_TREMOR.map((r) => ({ name: r.name, input: `σ ${r.sigma}`, score: r.score, pass: r.pass }))}
              floor={MIN_JITTER_VARIANCE}
              error={(s) => `TremorAttestationFailed(${s}, ${MIN_JITTER_VARIANCE})`}
            />
          </Section>

          <Section index={4} title="Gate 2 · parallax">
            <P>
              In a real room, near things sweep past the lens faster than far things. The frame is split into quadrants; each
              quadrant’s horizontal shift is found by normalised cross-correlation of column-luminance profiles with sub-pixel
              refinement. The spread between quadrants is depth. A photograph or a screen is one plane and has none.
            </P>
            <Code>{`structural = spread / (spread + ${STRUCTURAL_HALF_POINT})
motion     = min(1, meanPan / ${MOTION_SATURATION})
gyro       = min(1, rotationDeg / ${GYRO_SATURATION_DEG})
score      = round(1000 × (${PARALLAX_WEIGHTS.structural} × structural + ${PARALLAX_WEIGHTS.motion} × motion + ${PARALLAX_WEIGHTS.gyro} × gyro))
pass       = score ≥ ${MIN_PARALLAX_SCORE}`}</Code>
            <ReferenceTable
              rows={REFERENCE_PARALLAX.map((r) => ({
                name: r.name,
                input: `spread ${r.inputs.spread} · pan ${r.inputs.meanPan} · rot ${r.inputs.rotation}°`,
                score: r.score,
                pass: r.pass,
              }))}
              floor={MIN_PARALLAX_SCORE}
              error={(s) => `ParallaxAttestationFailed(${s}, ${MIN_PARALLAX_SCORE})`}
            />
            <H3>Evaluator mode</H3>
            <P>
              A laptop has no gyroscope, so its score cannot pass 800 and the real sweep is refused by construction. Only after
              that refusal, with its measured scores on screen, does the app offer a labelled replay. It substitutes two inputs: a
              synthetic handheld trace, computed from sine curves, for the accelerometer and gyroscope, and bundled sample
              footage for the camera frames, so a laptop that never moves can still complete it. The notice under the sweep, the
              console, the receipt and the ledger all carry the same sentence:
            </P>
            <Code>{REPLAY_DISCLOSURE}</Code>
          </Section>

          <Section index={5} title="Gate 3 · identity">
            <H3>Machinery</H3>
            <P>
              The serial plate is read on the device. Characters that plates and readers confuse are folded into one before
              hashing: {CONFUSION_SETS.map((s) => s.join("/")).join(", ")}. The asset id is keccak256 of that canonical serial, so
              any of those misreadings lands on the same machine and a different plate never does.
            </P>
            <H3>Property</H3>
            <P>
              A shop is bound to its H3 resolution-{H3_RESOLUTION} cell and its prepaid meter together: keccak256(h3Index ‖
              meterNumber). A cell is about {H3_RES10_CELL_AREA_M2.toLocaleString("en-US")} m², roughly 138 to 150 m across. It
              is a cell, not a tolerance radius: standing in the neighbouring cell fails. Fixes worse than ±{MAX_FIX_ACCURACY_M} m
              are refused by name, and the app keeps watching position and keeps the best reading.
            </P>
            <Code>{`SpatialLockFailed(registered, observed)`}</Code>
          </Section>

          <Section index={6} title="The payments rail">
            <P>
              Funding runs on Paystack&rsquo;s Charge API. Each deposit gets its own account number from Paystack,
              tied to that exact amount and valid for {DEPOSIT_WINDOW_MINUTES} minutes; it is not a standing account the merchant
              keeps. The confirmed transfer arrives as a signed charge.success webhook, verified by HMAC-SHA512 over the raw
              request bytes and credited once per Paystack reference, then split {formatBpsShort(TIER1_SPLIT_BPS)}/
              {formatBpsShort(tier2)}. If the webhook is slow, the vault reads the transaction back from Paystack. Withdrawals try a Paystack transfer and,
              where transfers are not enabled, settle in-app and say so. Nothing in the vault waits on the rail.
            </P>
          </Section>

          <Section index={7} title="Regions">
            <P>National numbers are checked for exact length. One market is piloted; the rest are configured and labelled so.</P>
            <Card className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-[12px]">
                <thead className="border-b border-hairline">
                  <tr>
                    {["Jurisdiction", "Dial code", "National number", "Currency", "Status"].map((h) => (
                      <th key={h} className="eyebrow px-4 py-2.5 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {JURISDICTIONS.map((j) => (
                    <tr key={j.code}>
                      <td className="px-4 py-2.5 font-medium">{j.name}</td>
                      <td className="tabular px-4 py-2.5">{j.dialCode}</td>
                      <td className="tabular px-4 py-2.5">{j.nationalLength} digits</td>
                      <td className="tabular px-4 py-2.5">{j.currency}</td>
                      <td className="px-4 py-2.5">
                        {j.status === "pilot" ? <Badge tone="moss">pilot</Badge> : <Badge tone="ochre">{NOT_PILOTED_BADGE}</Badge>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </Section>
        </div>
      </main>
      <Footer />
    </>
  );
}

function ReferenceTable({
  rows,
  floor,
  error,
}: {
  rows: { name: string; input: string; score: number; pass: boolean }[];
  floor: number;
  error: (score: number) => string;
}) {
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-[11.5px]">
        <thead className="border-b border-hairline">
          <tr>
            <th className="eyebrow px-4 py-2.5 font-medium">Reference</th>
            <th className="eyebrow px-4 py-2.5 font-medium">Inputs</th>
            <th className="eyebrow px-4 py-2.5 text-right font-medium">Score</th>
            <th className="eyebrow px-4 py-2.5 font-medium">Against {floor}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline">
          {rows.map((r) => (
            <tr key={r.name}>
              <td className="px-4 py-2.5">{r.name}</td>
              <td className="tabular px-4 py-2.5 text-slate-strong">{r.input}</td>
              <td className="tabular px-4 py-2.5 text-right">{r.score}</td>
              <td className={`tabular px-4 py-2.5 ${r.pass ? "text-moss" : "text-rust"}`}>{r.pass ? "accepted" : error(r.score)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
