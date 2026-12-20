# Tèmi

**Self-insurance for people who hate losing money.**

Tèmi (Yorùbá for *mine*) is an emergency micro-liquidity reserve for Nigerian street commerce. A premium is money handed to someone else, gone whether or not a loss comes. Tèmi keeps most of every deposit as the merchant's own money and pools a small share to cover a loss that lands before the merchant has saved for it.

Live: https://temi-zura.netlify.app

## How it works

- **The split.** Every deposit splits on arrival: **85%** to Tier 1, the merchant's own reserve, and **15%** to Tier 2, a mutual buffer pooled across merchants.
- **Tier 1 is yours.** Withdraw any amount at any moment at **0.00%**. No notice, no lock-up.
- **The fee touches only the pool.** The **1.50%** settlement fee applies to the Tier 2 draw of a claim and nothing else. A loss your own Tier 1 covers costs ₦0.
- **The solvency invariant.**

  ```
  payout = tier1Draw + min(remainingLoss, 10% × pool, 3 × lifetimeDeposits − lifetimeTier2Drawn, pool)
  ```

  The lifetime term is cumulative per merchant across every claim and every asset. Mutual draws at or below 1% of the pool settle instantly.
- **Evidence, not an adjuster.** A claim is released by three gates that run on the merchant's own phone. Nothing is uploaded, and every refusal names the number that failed it.
  1. **Tremor.** The accelerometer's σ must reach 0.01, because a phone resting on a table is refused: `TremorAttestationFailed(14, 100)`.
  2. **Parallax.** Near things must sweep past faster than far things, because a photograph has no depth: `ParallaxAttestationFailed(455, 850)`.
  3. **Identity.** Machinery re-reads its serial plate and must hash (keccak256) to the registered asset. A shop must stand in its registered H3 resolution-10 cell, about 12,291 m²: `SpatialLockFailed(registered, observed)`.
- **Evaluator mode.** A laptop has no accelerometer or gyroscope, so a real sweep from one is refused. Only after that refusal is a labelled replay offered. The camera stays live and a recorded handheld trace stands in for the motion sensors. The banner, the receipt and the console all say: *Sensor telemetry was replayed, not measured. This device has no accelerometer. A real claim from here is refused.*

Tèmi holds the funds. Payments run on Paystack in **test mode**; no real money moves.

## Try it

Nothing to sign up for. Open `/vault` to find two merchants already set up:

- **Mama Tunde**, a tailor in Balogun Market, with an industrial sewing machine.
- **Chidi**, an electronics trader in Alaba International, with a generator.

Switch between them in the header. **Reset demo** restores the seeded state.

## Run it locally

Requires Node.js 20 or later.

```bash
npm install
npm run dev
```

Then open http://localhost:3000. The OCR engine and its English model are copied into `public/vendor/tesseract` before `dev` and `build`, so plate reading works offline.

```bash
npm run typecheck   # tsc --noEmit
npm test            # unit tests: settlement, webhook, sweep, spatial, plate, regions, hashing, format
npm run test:e2e    # Playwright at 390 px and 1440 px
npm run build
```

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `PAYSTACK_SECRET_KEY` | Server only | Paystack **test** secret key. It is used to create customers and dedicated accounts, verify webhook signatures and attempt transfers. |

The key is read from `process.env` in route handlers and never reaches the browser. Do not commit it; `.env*` files are ignored. On Netlify, set it under **Site configuration → Environment variables**.

Without the key, the app still works end to end on the seeded path. The rail routes answer `RailNotConfigured`, deposits can be simulated in-app (labelled as such), and withdrawals settle in-app.

To receive transfers, point the Paystack test-mode webhook at:

```
https://<your-site>/api/rail/webhook
```

Paystack's demo bank funds a dedicated account: sign in with account `123 000 164 4` and PIN `0000`, then transfer to the account number the vault shows.

## Credits

Built on open-source software:

- [Next.js](https://nextjs.org) and [React](https://react.dev)
- [Tailwind CSS](https://tailwindcss.com)
- [Geist](https://vercel.com/font) Sans and Mono
- [lucide](https://lucide.dev) icons
- [Tesseract.js](https://tesseract.projectnaptha.com) for on-device OCR, with the `@tesseract.js-data/eng` model
- [H3](https://h3geo.org) via `h3-js`, Uber's hexagonal grid
- [Vitest](https://vitest.dev) and [Playwright](https://playwright.dev)
- Paystack's test-mode API for the payments rail
