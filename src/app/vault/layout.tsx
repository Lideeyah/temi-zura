import { VaultTopBar } from "@/components/vault/top-bar";
import { SiteFooter } from "@/components/site-header";

export default function VaultLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <VaultTopBar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      <SiteFooter />
    </>
  );
}
