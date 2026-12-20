import type { Metadata } from "next";
import { VaultDashboard } from "@/components/vault/dashboard";

export const metadata: Metadata = { title: "Vault · Tèmi" };

export default function VaultPage() {
  return <VaultDashboard />;
}
