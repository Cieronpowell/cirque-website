/**
 * Fans have no accounts, so per-person limits go by email. Two addresses that reach the same inbox
 * count as one person: "+anything" is dropped everywhere, and dots are dropped for Gmail.
 */
export function buyerKey(email: string): string {
  const clean = email.trim().toLowerCase()
  const at = clean.lastIndexOf('@')
  if (at < 1) return clean
  let name = clean.slice(0, at)
  let domain = clean.slice(at + 1)
  const plus = name.indexOf('+')
  if (plus > 0) name = name.slice(0, plus)
  if (domain === 'googlemail.com') domain = 'gmail.com'
  if (domain === 'gmail.com') name = name.replace(/\./g, '')
  return `${name}@${domain}`
}

/**
 * Text that must appear in every address with this key, to narrow a database search before
 * comparing keys. Kept to 16 characters: D1 refuses LIKE patterns over 50 bytes.
 */
export function buyerSearch(email: string): string[] {
  const key = buyerKey(email)
  const at = key.lastIndexOf('@')
  if (key.endsWith('@gmail.com')) return ['@gmail.com', '@googlemail.com']
  return [key.slice(0, at < 1 ? undefined : at).slice(0, 16)]
}

/** Why this many tickets breaks a tier's per-person limit, or null when it's fine (or has no limit). */
export function limitError(
  tier: { name: string; maxPerBuyer?: number | null },
  quantity: number,
  alreadyHas: number,
): string | null {
  const max = tier.maxPerBuyer
  if (!max || quantity + alreadyHas <= max) return null
  const rule = `${tier.name} is limited to ${max} per person`
  return alreadyHas > 0 ? `${rule}, and this email already has ${alreadyHas}.` : `${rule}.`
}
