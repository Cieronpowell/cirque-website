// No 0/O or 1/I/L, so codes read back over the phone without mistakes.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function randomCode(length: number): string {
  const bytes = new Uint8Array(length)
  globalThis.crypto.getRandomValues(bytes)
  let out = ''
  // 256 % 31 leaves a slight bias; reject the top bytes to keep every character equally likely.
  const limit = 256 - (256 % ALPHABET.length)
  let i = 0
  while (out.length < length) {
    if (i >= bytes.length) {
      globalThis.crypto.getRandomValues(bytes)
      i = 0
    }
    const b = bytes[i++]
    if (b < limit) out += ALPHABET[b % ALPHABET.length]
  }
  return out
}

/** Printed on tickets and emails, e.g. CQ-7KD9P2. */
export const newOrderNumber = () => `CQ-${randomCode(6)}`

/** Encoded in the QR code. 20 characters from 31 is about 99 bits: not guessable. */
export const newTicketCode = () => randomCode(20)

/** Secret in the link to a fan's tickets page. */
export const newAccessToken = () => randomCode(32)

export function isTicketCode(v: unknown): v is string {
  return typeof v === 'string' && new RegExp(`^[${ALPHABET}]{20}$`).test(v)
}
