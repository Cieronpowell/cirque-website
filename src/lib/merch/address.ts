/** Local delivery only covers Whistler, so the town and province are never asked for. */
export type Address = { line1: string; line2: string; postalCode: string }
export type AddressField = keyof Address

const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 120) : '')

/** Whistler's postal codes: V8E, and the older V0N 1B ones. */
const WHISTLER = /^(V8E \d[A-Z]\d|V0N 1B\d)$/

/** Checks a Whistler address and tidies the postal code to "V8E 0A1". */
export function checkAddress(raw: Partial<Record<AddressField, unknown>> | null | undefined):
  | { ok: true; address: Address }
  | { ok: false; error: string; field: AddressField } {
  const address: Address = {
    line1: text(raw?.line1),
    line2: text(raw?.line2),
    postalCode: text(raw?.postalCode).toUpperCase().replace(/[\s-]/g, '').replace(/^(.{3})(.{3})$/, '$1 $2'),
  }
  if (!address.line1) return { ok: false, error: 'Please enter your street address.', field: 'line1' }
  if (!/^[A-Z]\d[A-Z] \d[A-Z]\d$/.test(address.postalCode))
    return { ok: false, error: 'Please enter your postal code, like V8E 0A1.', field: 'postalCode' }
  if (!WHISTLER.test(address.postalCode)) return { ok: false, error: 'Sorry, we only deliver in Whistler.', field: 'postalCode' }
  return { ok: true, address }
}

/** On one line, for emails and the order page. */
export const addressLine = (a: Partial<Record<AddressField, string | null>> | null | undefined) =>
  a?.line1 ? [a.line2 ? `${a.line2}, ${a.line1}` : a.line1, 'Whistler', `BC ${a.postalCode ?? ''}`.trim()].join(', ') : ''
