import { VaultTopBar } from "@/components/vault/top-bar";

export default function VaultLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <VaultTopBar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">{children}</main>
    </>
  );
}
