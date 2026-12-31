/**
 * Signs what a link in an email points at, so nobody can make one up. It's worked out from
 * PAYLOAD_SECRET rather than stored, so changing that secret breaks the links already sent.
 * Start `text` with what the link is for, so one kind of link can't be used as another.
 */
export async function signLink(text: string, secret = process.env.PAYLOAD_SECRET): Promise<string> {
  if (!secret) throw new Error('PAYLOAD_SECRET is not set')
  const utf8 = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', utf8.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = await crypto.subtle.sign('HMAC', key, utf8.encode(text))
  return Array.from(new Uint8Array(mac).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Splits "<id>-<signature>", or null when it isn't shaped like one of ours. */
export function readSignedId(token: unknown): { id: number; signature: string } | null {
  const [, id, signature] = (typeof token === 'string' && /^(\d{1,15})-([0-9a-f]{32})$/.exec(token)) || []
  return id && signature ? { id: Number(id), signature } : null
}

/** Compares two signatures without stopping at the first difference. */
export function sameSignature(expected: string, given: string): boolean {
  if (expected.length !== given.length) return false
  let diff = 0
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i)
  return diff === 0
}
