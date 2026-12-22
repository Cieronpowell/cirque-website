export const PROVINCES = {
  AB: 'Alberta',
  BC: 'British Columbia',
  MB: 'Manitoba',
  NB: 'New Brunswick',
  NL: 'Newfoundland and Labrador',
  NS: 'Nova Scotia',
  NT: 'Northwest Territories',
  NU: 'Nunavut',
  ON: 'Ontario',
  PE: 'Prince Edward Island',
  QC: 'Quebec',
  SK: 'Saskatchewan',
  YT: 'Yukon',
} as const

export type Address = { line1: string; line2: string; city: string; province: string; postalCode: string }
export type AddressField = keyof Address

const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 120) : '')

/** Checks a Canadian address and tidies the postal code to "V8E 0A1". */
export function checkAddress(raw: Partial<Record<AddressField, unknown>> | null | undefined):
  | { ok: true; address: Address }
  | { ok: false; error: string; field: AddressField } {
  const address: Address = {
    line1: text(raw?.line1),
    line2: text(raw?.line2),
    city: text(raw?.city),
    province: text(raw?.province).toUpperCase(),
    postalCode: text(raw?.postalCode).toUpperCase().replace(/[\s-]/g, '').replace(/^(.{3})(.{3})$/, '$1 $2'),
  }
  if (!address.line1) return { ok: false, error: 'Please enter your street address.', field: 'line1' }
  if (!address.city) return { ok: false, error: 'Please enter your city or town.', field: 'city' }
  if (!Object.hasOwn(PROVINCES, address.province)) return { ok: false, error: 'Please pick your province.', field: 'province' }
  if (!/^[A-Z]\d[A-Z] \d[A-Z]\d$/.test(address.postalCode))
    return { ok: false, error: 'Please enter a Canadian postal code, like V8E 0A1.', field: 'postalCode' }
  return { ok: true, address }
}

/** On one line, for emails and the order page. */
export const addressLine = (a: Partial<Record<AddressField, string | null>> | null | undefined) =>
  [a?.line2 ? `${a.line2}, ${a.line1}` : a?.line1, a?.city, [a?.province, a?.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', ')
