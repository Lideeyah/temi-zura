import type { Metadata } from "next";
import { RegisterView } from "@/components/register/register-view";

export const metadata: Metadata = { title: "Register · Tèmi" };

export default function RegisterPage() {
  return <RegisterView />;
}
