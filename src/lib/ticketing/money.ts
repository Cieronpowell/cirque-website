/** All ticketing amounts are stored as whole cents (CAD) so sums never drift. */
export function toCents(dollars: number | null | undefined): number {
  if (dollars == null || !Number.isFinite(dollars)) return 0
  return Math.round(dollars * 100)
}

export function formatCents(cents: number | null | undefined): string {
  return new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(
    (cents ?? 0) / 100,
  )
}
