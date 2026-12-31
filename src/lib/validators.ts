/** Payload field validators. Each returns true when valid, or a message for the editor. */

export function validateUrl(value: unknown): true | string {
  if (value == null || value === '') return true
  if (typeof value !== 'string') return 'Enter a web address.'
  try {
    const u = new URL(value)
    return u.protocol === 'https:' || u.protocol === 'http:' ? true : 'Use an https:// web address.'
  } catch {
    return 'Use a full web address, starting with https://'
  }
}

/** A site path like /events, or a full web address. */
export function validateLink(value: unknown): true | string {
  if (typeof value === 'string' && /^\/(?!\/)/.test(value)) return true
  return validateUrl(value) === true ? true : 'Use a site path like /events, or a full https:// address.'
}

export function validateEndDate(value: unknown, start: unknown): true | string {
  if (!value || !start) return true
  return new Date(value as string) >= new Date(start as string)
    ? true
    : 'The end must be after the start.'
}

/** An optional per-person ticket limit: blank, or a whole number from 1 up. */
export function validateTicketLimit(value: unknown): true | string {
  if (value == null) return true
  return Number.isInteger(value) && (value as number) >= 1 ? true : 'Use a whole number, 1 or more, or leave it blank.'
}

/** Merch stock: whole numbers, and each size only once. */
export function validateStock(value: unknown): true | string {
  if (!Array.isArray(value)) return true
  const sizes = value.map((r) => (r as { size?: string } | null)?.size).filter(Boolean)
  if (new Set(sizes).size !== sizes.length) return 'Each size can only be listed once.'
  const bad = value.some((r) => {
    const q = (r as { quantity?: unknown } | null)?.quantity
    return !Number.isInteger(q) || (q as number) < 0
  })
  return bad ? 'Use a whole number, 0 or more, for each size.' : true
}

/** An optional phone number people can tap to call. */
export function validatePhone(value: unknown): true | string {
  if (value == null || value === '') return true
  return typeof value === 'string' && /^\+?[\d\s().-]+$/.test(value) && value.replace(/\D/g, '').length >= 7 ? true : 'Use a full phone number, like 604-555-0123.'
}
