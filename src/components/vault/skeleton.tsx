/** Ruled placeholders: an empty page waiting to be filled, not a feature that failed to load. */
export function VaultSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2" aria-busy="true" aria-label="Loading the vault">
      {[0, 1, 2].map((i) => (
        <div key={i} className={`ruled h-48 rounded-card border border-hairline bg-card ${i === 0 ? "lg:col-span-2" : ""}`} />
      ))}
    </div>
  );
}
