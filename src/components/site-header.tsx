import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "./brand-mark";

export function SiteHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-paper/90 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="-m-1 rounded-control p-1" aria-label="Tèmi home">
          <Wordmark />
        </Link>
        <nav className="flex items-center gap-1 text-sm sm:gap-2" aria-label="Primary">
          {children ?? (
            <>
              <Link href="/#simulator" className="hidden rounded-control px-3 py-2 text-muted hover:text-ink sm:inline-flex">
                Simulator
              </Link>
              <Link href="/#gates" className="hidden rounded-control px-3 py-2 text-muted hover:text-ink sm:inline-flex">
                Evidence
              </Link>
              <Link
                href="/vault"
                className="inline-flex min-h-10 items-center rounded-control border border-ink bg-ink px-4 font-medium text-surface hover:bg-ink/90"
              >
                Open the vault
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-hairline">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          Tèmi · Yorùbá for <em>mine</em>. Built for Zura Hack Beta Edition, Fintech and Payments.
        </p>
        <p>Sandbox build. Payments run on Paystack test mode and no real money moves.</p>
      </div>
    </footer>
  );
}
