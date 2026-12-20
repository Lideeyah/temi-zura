import { Badge } from "../ui/primitives";

/** Ochre label on every surface that shows a Paystack account number. */
export function SandboxLabel({ className }: { className?: string }) {
  return (
    <Badge tone="ochre" className={className}>
      Sandbox · Paystack test mode · no real money
    </Badge>
  );
}
