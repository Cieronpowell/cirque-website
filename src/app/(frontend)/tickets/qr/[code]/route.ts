import QRCode from 'qrcode'

import { isTicketCode } from '@/lib/ticketing/codes'

/** QR image for ticket emails (email apps don't show inline SVG). It only encodes the code it's given. */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  if (!isTicketCode(code)) return new Response('Not found', { status: 404 })
  const png = await QRCode.toBuffer(code, { width: 440, margin: 2, errorCorrectionLevel: 'M' })
  return new Response(new Uint8Array(png), {
    headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=31536000, immutable' },
  })
}
