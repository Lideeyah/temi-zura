import { VaultTopBar } from "@/components/vault/top-bar";

export default function VaultLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <VaultTopBar />
      <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-6 sm:px-6 sm:py-10">{children}</main>
    </>
  );
}
