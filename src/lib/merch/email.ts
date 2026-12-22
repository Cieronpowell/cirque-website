import { formatCents } from '../ticketing/money'

export type MerchEmailInput = {
  siteUrl: string
  orderNumber: string
  accessToken: string
  buyerName: string
  items: Array<{ name: string; size: string; quantity: number; unitPrice: number }>
  /** cents */
  shipping: number
  totalCents: number
  pickup?: { event: string; when: string; where: string; note: string } | null
  shipTo?: string | null
  policy: string
  supportEmail?: string | null
  gstNumber?: string | null
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export const merchOrderUrl = (siteUrl: string, token: string) => `${siteUrl}/merch/order/${token}`

/** e.g. "2 × Big Top Tee (M)". One-size items don't mention the size. */
export const lineLabel = (l: { name: string; size: string; quantity: number }) =>
  `${l.quantity} × ${l.name}${l.size === 'One size' ? '' : ` (${l.size})`}`

/** The merch confirmation email. Plain inline styles so it renders in Gmail. */
export function merchEmail(input: MerchEmailInput) {
  const link = merchOrderUrl(input.siteUrl, input.accessToken)
  const subject = `Your merch order ${input.orderNumber}`
  const how = input.pickup
    ? {
        title: 'Pick it up',
        lines: [`${input.pickup.event}`, [input.pickup.when, input.pickup.where].filter(Boolean).join(' · '), input.pickup.note],
      }
    : { title: "We'll deliver it to", lines: [input.shipTo ?? ''] }

  const html = `<!doctype html><html><body style="margin:0;background:#f4ead5;font-family:Arial,sans-serif;color:#2b1d14">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
  <table role="presentation" width="100%" style="max-width:520px;background:#fffaf0;border-radius:12px;padding:24px"><tr><td>
    <h1 style="margin:0 0 8px;color:#b3261e;font-size:26px">Thanks for your order</h1>
    <p style="margin:0 0 16px">Hi ${esc(input.buyerName)}, your order number is <strong>${input.orderNumber}</strong>.</p>
    <table role="presentation" width="100%" style="border-top:1px solid #d9c9a8;border-bottom:1px solid #d9c9a8;margin:0 0 16px">
      ${input.items
        .map((i) => `<tr><td style="padding:6px 0">${esc(lineLabel(i))}</td><td align="right">${formatCents(i.unitPrice * i.quantity)}</td></tr>`)
        .join('')}
      ${input.shipping > 0 ? `<tr><td style="padding:6px 0">Delivery</td><td align="right">${formatCents(input.shipping)}</td></tr>` : ''}
    </table>
    <p style="margin:0 0 16px">Total paid: <strong>${formatCents(input.totalCents)}</strong>${input.gstNumber ? ` (GST no. ${esc(input.gstNumber)})` : ''}</p>
    <h2 style="margin:0 0 4px;font-size:18px">${how.title}</h2>
    ${how.lines.filter(Boolean).map((l) => `<p style="margin:0 0 4px">${esc(l)}</p>`).join('')}
    <p style="margin:16px 0"><a href="${link}" style="color:#b3261e">See your order online</a></p>
    <div style="font-size:12px;color:#6b4f3a">
      <p>${esc(input.policy)}</p>
      ${input.supportEmail ? `<p>Questions? Email <a href="mailto:${esc(input.supportEmail)}">${esc(input.supportEmail)}</a>.</p>` : ''}
      <p>The Cirque · Whistler, BC</p>
    </div>
  </td></tr></table></td></tr></table></body></html>`

  const text = [
    `Thanks for your order, ${input.buyerName}.`,
    `Order ${input.orderNumber}`,
    '',
    ...input.items.map((i) => `${lineLabel(i)}: ${formatCents(i.unitPrice * i.quantity)}`),
    ...(input.shipping > 0 ? [`Delivery: ${formatCents(input.shipping)}`] : []),
    `Total paid: ${formatCents(input.totalCents)}`,
    '',
    how.title,
    ...how.lines.filter(Boolean),
    '',
    `Your order: ${link}`,
    '',
    input.policy,
    ...(input.supportEmail ? [`Questions? ${input.supportEmail}`] : []),
  ].join('\n')

  return { subject, html, text }
}
