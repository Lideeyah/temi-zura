# Tèmi

Tèmi is an emergency reserve for Nigerian market traders and workshop owners: each deposit is split between the merchant's own balance, which they can withdraw at any time for nothing, and a mutual pool that pays out when a registered machine or shop is lost and the merchant proves the loss on their own phone.

Live: https://temi-zura.netlify.app

```bash
npm install
npm run dev
```

Then open http://localhost:3000/vault. Two merchants are seeded in localStorage, so there is no signup, and **Reset demo** in the header restores them. The app runs without any keys. Bank transfers need one environment variable, described under [Payment rail](#payment-rail).

## Economics

Every rule lives in [`src/lib/constants.ts`](src/lib/constants.ts), and the UI imports these names instead of writing numbers inline. The table below lists them as the source declares them, so it can be diffed against the file. Amounts are integer kobo and rates are basis points, with `BPS_DENOMINATOR = 10_000`.

| Constant | Value | What it governs |
| --- | --- | --- |
| `TIER1_SPLIT_BPS` | `8500` | Share of every deposit kept as the merchant's own Tier 1 reserve. The remaining 15% goes to Tier 2, the mutual pool. |
| `PROTOCOL_SETTLEMENT_FEE_BPS` | `150` | Settlement fee of 1.50%, charged on the Tier 2 draw only. |
| `TIER2_DRAW_CAP_BPS` | `1000` | The most one claim can draw from the mutual pool: 10% of the pool. |
| `INSTANT_TIER2_CAP_BPS` | `100` | A mutual draw at or below 1% of the pool settles instantly. |
| `LIFETIME_DEPOSIT_MULTIPLE` | `3` | Cap on a merchant's cumulative mutual draws, as a multiple of their lifetime deposits. |
| `TIER1_WITHDRAWAL_FEE_BPS` | `0` | Fee on a Tier 1 withdrawal. |
| `TARGET_RESERVE_MOVABLE_BPS` | `3000` | Reserve target for movable machinery: 30% of declared value. |
| `TARGET_RESERVE_PROPERTY_BPS` | `2000` | Reserve target for fixed commercial property: 20% of declared value. |
| `MIN_JITTER_VARIANCE` | `100` | Gate 1 floor, handheld tremor. |
| `MIN_PARALLAX_SCORE` | `850` | Gate 2 floor, motion parallax, out of `PARALLAX_SCALE = 1000`. |
| `MAX_FIX_ACCURACY_M` | `100` | Gate 3 floor for property: the worst location fix accepted, in metres. |
| `SEED_POOL_KOBO` | `48_200_000 * KOBO_PER_NAIRA` | Starting size of the seeded mutual pool, ₦48,200,000. |

The settlement fee is charged on the mutual draw alone. The portion of a loss met from the merchant's own Tier 1 carries no fee, and a claim covered entirely by Tier 1 costs nothing and settles instantly.

The payout formula, as implemented in `quote()` in [`src/lib/settlement.ts`](src/lib/settlement.ts), where `bps(x, r)` is `floor(x * r / 10000)` computed with BigInt:

```text
claim is valid only if   0 < claimedLoss <= asset.declaredValue
pool                   = max(0, pool.balance)

tier1Draw              = min(claimedLoss, tier1)
remainingLoss          = claimedLoss - tier1Draw
poolCap                = bps(pool, TIER2_DRAW_CAP_BPS)
lifetimeHeadroom       = max(0, LIFETIME_DEPOSIT_MULTIPLE * lifetimeDeposits - lifetimeTier2Drawn)

tier2Draw              = min(remainingLoss, poolCap, lifetimeHeadroom, pool)
settlementFee          = bps(tier2Draw, PROTOCOL_SETTLEMENT_FEE_BPS)
payout                 = tier1Draw + tier2Draw
netPayout              = payout - settlementFee
instant                = tier2Draw <= bps(pool, INSTANT_TIER2_CAP_BPS)
```

The lifetime cap is cumulative per merchant. `lifetimeTier2Drawn` is one running total on the merchant's book, increased by every mutual draw across every claim and every asset, so registering more assets does not open more headroom. A merchant with ₦100,000 of lifetime deposits and three registered assets draws ₦300,000 from the pool in total and no more; `tests/unit/settlement.test.ts` asserts exactly that.

`settle()` applies an instant quote. The Tier 1 portion is the merchant's own money released for the loss, so it stays in Tier 1 and stays withdrawable. The mutual draw, net of the fee, is credited into Tier 1; the pool falls by `tier2Draw`, and the fee is added to `feesCollected`. A quote that is not instant is written to the ledger as queued for review and moves no money.

A worked case from `tests/unit/claim-quote.test.ts`: the seeded merchant Mama Tunde deposits ₦40,000, which takes her Tier 1 to ₦629,000 and her lifetime deposits to ₦740,000. She then claims ₦900,000 against her ₦1,200,000 sewing machine. Tier 1 meets ₦629,000 of it, the mutual draw is ₦271,000, the fee is ₦4,065, and ₦266,935 is credited to Tier 1.

## Payment rail

Funding runs over Paystack in test mode, through three server routes under `src/app/api/rail/`. The only environment variable is `PAYSTACK_SECRET_KEY`. It is read in [`src/lib/rail/server/paystack.ts`](src/lib/rail/server/paystack.ts) on each call, which is the only `process.env` read in `src/`, and it never reaches the client bundle.

A bank deposit starts with `POST /api/rail/deposit`. The server sends Paystack's Charge API a request with the merchant's email, the amount in kobo, `currency: "NGN"` and `bank_transfer.account_expires_at` set `DEPOSIT_WINDOW_MINUTES = 30` minutes ahead. Amounts run from ₦100 to ₦5,000,000. Paystack answers with an account number, account name, bank and reference that are valid for this one deposit, and the panel shows them with a countdown to the expiry. The number is not an account the merchant keeps.

Paystack confirms a payment by calling `POST /api/rail/webhook`. The route reads the request as raw bytes and computes HMAC-SHA512 over those bytes, keyed with the secret key. It compares the result with the `x-paystack-signature` header in constant time, and only then parses the JSON. A mismatch returns `401 InvalidSignature`. Only `charge.success` events in NGN with a positive whole amount are credited, and each credit is split 85/15 by the same `splitDeposit()` the vault uses. The Paystack reference is the idempotency key: a reference that has already been recorded returns `duplicate: true` and credits nothing. The browser store also refuses a reference it has already credited.

While a deposit is open, the panel polls `GET /api/rail/deposit?reference=` every 3 seconds until 60 seconds after the account expires. The route checks the webhook's credit store first and reports `confirmedBy: "webhook"`. If the webhook landed on another server instance, it reads the transaction back from Paystack's `/transaction/verify/` and reports `confirmedBy: "paystack"`. Withdrawals call Paystack's transfer endpoints; when transfers are unavailable on the account, the withdrawal settles in-app and the ledger says so. Without the key, the bank transfer button is disabled with a reason, the webhook returns `503 RailNotConfigured`, and the in-app top-up still funds the reserve.

### Completing a test transfer yourself

Paystack's test mode issues the account number but does not mark the charge successful on its own, so the deposit waits. You can deliver the event Paystack would send, signed with your own test key. This works against a local server, because only you hold your key and the credit store lives in that one process.

```bash
PAYSTACK_SECRET_KEY=sk_test_your_key npm run dev
```

In http://localhost:3000/vault, press **Deposit**, keep **Bank transfer**, enter an amount and press **Get an account number for this deposit**. Copy the **Reference** from the panel, then send the signed event, with the amount in kobo:

```bash
export PAYSTACK_SECRET_KEY=sk_test_your_key REF=the_reference AMOUNT=5000000
BODY=$(printf '{"event":"charge.success","data":{"reference":"%s","amount":%s,"currency":"NGN","status":"success"}}' "$REF" "$AMOUNT")
SIG=$(printf '%s' "$BODY" | openssl dgst -sha512 -hmac "$PAYSTACK_SECRET_KEY" | awk '{print $NF}')
curl -s -X POST http://localhost:3000/api/rail/webhook -H "content-type: application/json" -H "x-paystack-signature: $SIG" --data-raw "$BODY"
```

The response is `{"ok":true,"credited":true,...}` with the 85/15 split. Within 3 seconds the panel resolves and the ledger records `Paystack bank transfer · confirmed by signed webhook`. Sending the same command again returns `"duplicate":true` and the balance does not move. Changing one byte of `BODY` after signing returns `401`.

## The three gates

A claim settles only when all three gates pass. Each gate shows its floor before it runs, and each refusal names the measurement that failed it. The sweep that feeds gates 1 and 2 lasts `SWEEP_DURATION_MS = 3000` and runs on the merchant's own hardware. Camera frames are drawn to an in-memory canvas and reduced to 160 by 120 greyscale arrays, device motion is read from `devicemotion` events, and the verdict is computed in the browser by the pure functions in [`src/lib/sweep.ts`](src/lib/sweep.ts). Nothing is uploaded. The ledger keeps a SHA-256 hash of the verdict, and the only network calls the client makes are to the payment rail routes. Plate OCR also runs on the device, with the engine and the English model served from this origin by `scripts/vendor-ocr.mjs`.

### Gate 1: handheld tremor

The floor is `MIN_JITTER_VARIANCE = 100`, and there is no upper bound. The gate measures the population standard deviation of the accelerometer magnitude, `|accelerationIncludingGravity|` in m/s², over the sweep. It multiplies that by `JITTER_SCALE = 10_000` and rounds. A phone held in a hand shakes. A device on a table, or one with no accelerometer, does not.

| Reference reading | σ | Score | Verdict |
| --- | --- | --- | --- |
| Resting on a surface | 0.00141 | 14 | Refused: `TremorAttestationFailed(14, 100)` |
| Synthetic handheld trace | 0.27571 | 2757 | Passes |
| No accelerometer readings | none | 0 | Refused: `TremorAttestationFailed(0, 100)` |

### Gate 2: motion parallax

The floor is `MIN_PARALLAX_SCORE = 850` out of 1000. When a camera pans across a real room, near objects move across the frame faster than far ones. A photograph or a screen moves as one plane. Each frame is split into quadrants, and each quadrant is reduced to a mean-centred column-luminance profile. That profile is cross-correlated with the previous frame's over shifts of up to `MAX_SHIFT = 12` pixels, and a parabola through the peak refines the shift to sub-pixel accuracy. A frame pair is discarded if any quadrant's peak correlation is below 0.5, so blank frames contribute no motion. The inputs are:

- `spread`: the largest quadrant's mean pan minus the smallest, in pixels per frame.
- `meanPan`: the mean pan across all four quadrants.
- `rotation`: the gyroscope's rotation rate integrated over the sweep, in degrees.

```text
structural = spread / (spread + 0.45)
motion     = min(1, meanPan / 4)
gyro       = min(1, rotation / 8)
score      = round(1000 * (0.55 * structural + 0.25 * motion + 0.20 * gyro))
```

The weights are `PARALLAX_WEIGHTS` in `sweep.ts`. Without a gyroscope the gyro term is 0, so the best possible score is 550 + 250 = 800. That is below 850, and a device with no gyroscope cannot pass however its camera moves.

| Reference reading | spread | meanPan | rotation | Score | Verdict |
| --- | --- | --- | --- | --- | --- |
| Real 3D scene, handheld | 2.3 | 5.2 | 9.4 | 910 | Passes |
| Real 3D scene, handheld, slower | 2.05 | 4.6 | 8.8 | 901 | Passes |
| Laptop without gyroscope | 1,000,000 | 6 | 0 | 800 | Refused: `ParallaxAttestationFailed(800, 850)` |
| Flat screen or photograph | 0.0045 | 4.4 | 8.6 | 455 | Refused: `ParallaxAttestationFailed(455, 850)` |
| Replayed video | 0 | 2 | 5.4 | 260 | Refused: `ParallaxAttestationFailed(260, 850)` |
| Blank frames | 0 | 0 | 8.2 | 200 | Refused: `ParallaxAttestationFailed(200, 850)` |
| Static camera | 0 | 0.08 | 0.16 | 9 | Refused: `ParallaxAttestationFailed(9, 850)` |

These are `REFERENCE_PARALLAX` and `REFERENCE_TREMOR` in `sweep.ts`, and the test suite recomputes each score from its inputs.

### Gate 3: identity

This gate has no score. The claimed asset must be reproduced exactly. For machinery, the merchant re-reads the serial plate with on-device OCR. The serial is normalised so that characters OCR confuses on stamped plates collapse to one: `0 O D Q`, `1 I L T` and `5 S`. The keccak256 of the normalised serial must equal the registered asset id. A plate read as `SM5K2407OO51` matches a machine registered as `SM5K24070051`, and `SM5K24070052` does not. A mismatch is refused as `SpatialLockFailed(registered, observed)` with both hashes shown.

For property, the location fix must be no worse than ±100 m, so a fix of ±412.4 m is refused as `LocationFixTooCoarse(±412 m, ±100 m)`. The fix must then resolve to the registered H3 cell at resolution `H3_RESOLUTION = 10`, about 12,291 m², exactly. This is not a radius. All six neighbouring cells are refused as `SpatialLockFailed(registered, observed)`. A shop's asset id is the keccak256 of its H3 cell and its prepaid meter number together, so the cell alone or the meter alone cannot re-register it.

### The evaluator path

A judge on a laptop has no accelerometer or gyroscope the browser can read, so the gates refuse them, and the app does not skip this. The first sweep always runs on the real sensors. On a device that reports no motion readings it fails gate 1 with `TremorAttestationFailed(0, 100)` and fails gate 2 with a score no higher than 800. The replay control does not exist until that real attempt has been refused on a device that reported no motion events.

After that refusal, a steel **Evaluator mode** notice quotes the measured refusals, such as `TremorAttestationFailed(0, 100) · ParallaxAttestationFailed(0, 850)` for a webcam on a desk, and offers **Replay with labelled substitutes**. The replay substitutes two inputs. A synthetic handheld trace replaces the accelerometer and gyroscope: `syntheticHandheldTrace()` in [`src/lib/footage.ts`](src/lib/footage.ts) computes 180 samples from sine curves at 60 Hz, and they measure 2757 on gate 1. It is not a recording of any device. Bundled sample footage of the depth scene replaces the camera frames, and the viewfinder plays that footage under the caption `Bundled sample footage · not this camera` instead of showing the live camera. Because neither input depends on the laptop moving, the replay passes gates 1 and 2 on a laptop that sits still, scoring 939 on gate 2. Gate 3 still has to match. The disclosure names both substitutes and appears under the sweep, in the sweep console, on the receipt, in the ledger and in the browser console:

> Replayed, not measured. A synthetic handheld trace replaced this device's motion sensors, and bundled sample footage replaced its camera frames. This device reported no motion sensors, so a real claim from it is refused.

The refused real attempt stays in the sweep console above the replay. On a device with no camera at all, bundled footage stands in for the frames of a real sweep, and the app shows `Camera frames came from bundled footage, not this device's camera.` **Attempt spoof** sweeps bundled footage of a single flat plane, with the same synthetic handheld trace standing in for the hand, so gate 1 passes. It is refused at gate 2 with `ParallaxAttestationFailed(455, 850)`.

## Architecture

```text
src/
  app/
    page.tsx                      landing page, reserve simulator, the two seeded merchants
    vault/page.tsx                merchant vault: balances, deposit, withdraw, register, claim
    whitepaper/page.tsx           mechanism write-up
    api/rail/deposit/route.ts     POST opens a Charge API bank transfer; GET reads one deposit's state
    api/rail/webhook/route.ts     reads raw bytes and passes them to the webhook handler
    api/rail/withdraw/route.ts    Paystack transfer to a bank, settling in-app when transfers are unavailable
    api/rail/status/route.ts      reports whether PAYSTACK_SECRET_KEY is set
  lib/
    constants.ts                  every economic rule and gate floor
    settlement.ts                 split, withdrawal, quote, settle, reserve planning; pure, integer kobo
    sweep.ts                      gates 1 and 2: tremor, parallax, reference readings, disclosures
    sweep-capture.ts              device motion and camera sampling in the browser
    footage.ts                    rendered depth and flat scenes, synthetic handheld motion trace
    plate.ts                      serial normalisation over OCR confusion sets, candidate ranking
    ocr-client.ts                 tesseract.js worker loaded from this origin
    spatial.ts                    gate 3 for property: fix accuracy, H3 cell lock, meter numbers
    hashing.ts                    keccak256 from FIPS 202; SHA-256 and HMAC-SHA512 via Web Crypto
    regions.ts                    jurisdictions, national number lengths, pilot status
    format.ts                     money formatting and parsing in integer minor units
    catalog.ts                    simulator bounds and asset presets
    rail/charge.ts                Charge API request builder, response reader, status mapping
    rail/webhook.ts               signature check, event filter, idempotent credit
    rail/types.ts                 request and response shapes shared by routes and UI
    rail/server/paystack.ts       server-only Paystack client, sole reader of the secret key
    rail/server/credit-store.ts   in-memory credit store, one per server instance
    demo/seed.ts                  two merchants, their assets and ledgers, the seeded pool
    demo/store.ts                 localStorage store (temi.demo.v1) and the actions that change it
    demo/claim-default.ts         suggested claim: 75% of the asset's declared value
  components/
    claim/                        claim sheet, sweep panel, identity gate, receipt
    register/                     machinery and property registration, plate reader
    vault/                        dashboard, deposit and withdraw sheets, ledger, header
    instruments/                  viewfinder, accelerometer trace, footage player for substituted frames
    ui/primitives.tsx             buttons, notices, sheets, tabs, metric rows
    motion/                       entrance and count-up motion, off under reduced motion
scripts/vendor-ocr.mjs            copies the OCR engine and English model into public/
tests/unit/                       Vitest suites
tests/e2e/                        Playwright specs and the two fake-camera fixtures
```

## Verification

Each command below checks a claim in this document.

```bash
npm run typecheck
```

This runs the TypeScript compiler over the whole project with `--noEmit`.

```bash
npm test
```

This runs 96 Vitest tests in 10 files and 25 `describe` blocks, with 244 `expect` calls written in the sources. `it.each` rows count as separate tests.

| File | Tests | What it proves |
| --- | --- | --- |
| `settlement.test.ts` | 24 | The 85/15 split never drifts a kobo. Tier 1 withdrawal costs exactly 0. The fee is 1.50% of the Tier 2 draw and 0 on Tier 1. Each of the four invariant terms binds in its own case. The lifetime cap holds across three assets. A seeded random sequence of operations never goes negative or pays more than the pool. |
| `claim-quote.test.ts` | 3 | The ₦40,000 deposit and ₦900,000 claim worked through above. |
| `sweep.test.ts` | 19 | Every gate 1 and gate 2 reference reading. The parallax formula recomputed by hand. Sub-pixel shift recovery. Rendered depth, flat, blank and static scenes scored end to end. The replay's two substitutes pass on their own, and the disclosure names both and states that a real claim is refused. |
| `spatial.test.ts` | 7 | Resolution-10 cell area, exact cell match, all six neighbours refused, the ±100 m fix floor, meter validation. |
| `plate.test.ts` | 6 | Confusion-set normalisation, misreads matching, other serials refused, label-first candidate ranking. |
| `webhook.test.ts` | 8 | A signed `charge.success` credits and splits. A tampered body or wrong signature is refused. A repeated reference credits once. The body is verified before it is parsed. |
| `charge.test.ts` | 5 | Charge API request shape, amount bounds, response reading, status mapping. |
| `hashing.test.ts` | 9 | keccak256, SHA-256 and HMAC-SHA512 against published vectors, including RFC 4231 case 2. |
| `regions.test.ts` | 8 | Four jurisdictions, with only Nigeria piloted. Exact national number lengths. |
| `format.test.ts` | 7 | Money formatting and parsing with integer arithmetic only. |

```bash
npx playwright install chromium
npm run test:e2e
```

This builds the production app, serves it on port 3418 and runs 6 browser tests in 2 files (100 `expect` calls) twice. The `mobile-390` project uses a 390 by 844 viewport and the `desktop-1440` project uses 1440 by 900. Any `console.error` or unhandled page error fails the test. Chromium's fake camera plays a Y4M file that `tests/e2e/global-setup.ts` renders, so the real `getUserMedia` path runs: the depth scene for `temi.spec.ts`, and a single frame that never moves for `evaluator-static.spec.ts`. Geolocation is fixed at 6.4541, 3.3947 with ±24 m accuracy.

These assertions show that a flat photograph is refused:

- In `sweep.test.ts`, "separates a real depth scene from a flat plane, blank frames and a static camera" expects the flat scene, with the synthetic handheld trace, to score exactly 455 and fail gate 2.
- In the browser test "sweep: evaluator mode refuses first, spoof refuses, valid replay settles", pressing **Attempt spoof** must put `ParallaxAttestationFailed(455, 850)` in the gate 2 row and leave the settle button disabled.

These assertions show that a device with no gyroscope refuses itself:

- In `sweep.test.ts`, "caps a device with no gyroscope at 800, below the threshold by construction" scores `spread: Number.MAX_SAFE_INTEGER, meanPan: 1000, rotation: 0` and expects at most 800 and a failed gate. The same file's scene test expects the depth scene to fail both gates when no sensors are present.
- In the same browser test, headless Chromium reports no device motion, so the first real sweep must fail with `TremorAttestationFailed(n, 100)` and `ParallaxAttestationFailed(n, 850)` where n is at most 800. Before that attempt, the replay button must not exist.

The browser test "evaluator path completes on a stationary laptop with a live camera" drives the judge's path with a fake camera showing one static frame. It asserts these steps in order:

- Nothing is offered before the real sweep.
- The real sweep fails with `TremorAttestationFailed(0, 100)` and a parallax score below 100.
- The evaluator notice quotes both measured refusals.
- After the replay, both gates reach a pass while the viewfinder plays the labelled footage.
- The disclosure names the motion sensors and the camera frames and says a real claim is refused.
- The refused attempt is still in the console, and the claim settles with the disclosure on the receipt.

To run only these checks:

```bash
npx vitest run tests/unit/sweep.test.ts -t "no gyroscope"
```

```bash
npx vitest run tests/unit/sweep.test.ts -t "flat plane"
```

```bash
npx playwright test -g "sweep|stationary laptop"
```

```bash
npm run build
```

The production build has no errors and no warnings.

```bash
grep -rn "process.env" src
```

This prints one line, in `src/lib/rail/server/paystack.ts`.

## Known limits

Sensor telemetry is not hardware-attested. The gates read whatever `devicemotion` events and camera frames the browser hands them, so the app cannot tell a replayed trace from a measured one. The labelled replay in the evaluator path passes gates 1 and 2 for exactly this reason.

The payment rail is Paystack in test mode, and no naira moves. Test charges do not confirm on their own. The webhook credit store is in memory, one per server instance, so a credit can be missed when a deploy restarts or the poll reaches a different instance; the read-back from Paystack covers the second case.

Nigeria is the only market with a pilot behind it. Ghana, Kenya and a global profile are configured, with their currencies and exact national number lengths, and the app labels them `configured, not yet piloted`.

Balances, ledgers and the pool live in the browser's localStorage and are seeded, not shared between devices. A mutual draw above 1% of the pool is queued for review, and nothing in this build carries out that review.

## Credits

Tèmi is built on these open-source projects:

- [Next.js](https://nextjs.org) (MIT) and [React](https://react.dev) (MIT).
- [Tailwind CSS](https://tailwindcss.com) (MIT).
- [Geist](https://vercel.com/font) (OFL-1.1) for type.
- [Lucide](https://lucide.dev) (ISC) for icons.
- [H3](https://h3geo.org) through `h3-js` (Apache-2.0) for the spatial lock.
- [Tesseract.js](https://tesseract.projectnaptha.com), `tesseract.js-core` (Apache-2.0) and `@tesseract.js-data/eng` (MIT) for on-device OCR.
- [TypeScript](https://www.typescriptlang.org) (Apache-2.0).
- [Vitest](https://vitest.dev) (MIT) and [Playwright](https://playwright.dev) (Apache-2.0) for testing.
- [Netlify CLI](https://github.com/netlify/cli) (MIT) for deploys.
