export function VaultSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-3" aria-busy="true" aria-label="Loading the vault">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className={`h-44 animate-pulse rounded-card border border-hairline bg-surface ${i === 0 ? "lg:col-span-2" : ""}`} />
      ))}
    </div>
  );
}
