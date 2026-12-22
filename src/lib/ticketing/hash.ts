/** One-way hash of an IP address, so we can limit holds per address without storing it. */
export async function hashIp(ip: string, secret = process.env.PAYLOAD_SECRET ?? '') {
  const data = new TextEncoder().encode(`${secret}:${ip}`)
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function sha256Hex(text: string) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}
