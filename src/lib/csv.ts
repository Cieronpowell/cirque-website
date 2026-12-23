/** One CSV cell: quoted when it needs to be, and never run as a formula by a spreadsheet. */
export function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v)
  const safe = typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s
  return /[",\n\r]/.test(safe) || safe !== s ? `"${safe.replace(/"/g, '""')}"` : safe
}
