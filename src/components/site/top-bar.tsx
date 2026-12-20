import Link from "next/link";
import { Wordmark } from "../brand-mark";

export function TopBar() {
  return (
    <header className="border-b border-hairline">
      <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/" className="focus-ring -m-1 rounded-control p-1" aria-label="Tèmi home">
          <Wordmark />
        </Link>
        <nav className="flex items-center gap-1 text-[13px]" aria-label="Primary">
          <Link href="/whitepaper" className="focus-ring rounded-control px-3 py-2.5 text-slate-strong transition-colors duration-150 hover:text-ink">
            Whitepaper
          </Link>
          <Link href="/vault" className="focus-ring rounded-control px-3 py-2.5 font-medium text-ink transition-colors duration-150 hover:bg-ink/[0.04]">
            Open the vault
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-hairline">
      <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-8 text-[11.5px] text-slate-strong sm:px-8">
        <p>
          Tèmi · Yorùbá for <em>mine</em> · Zura Hack Beta Edition, Fintech and Payments
        </p>
        <p>Sandbox build. Payments run on Paystack test mode; no real money moves.</p>
      </div>
    </footer>
  );
}
