import { describe, expect, it } from 'vitest'

import { ticketEmail } from '@/lib/ticketing/email'

const input = {
  siteUrl: 'https://cirque.example',
  orderNumber: 'CQ-ABC234',
  accessToken: 'TOKEN123',
  buyerName: 'Ada <script>',
  event: { title: 'Night Circus', date: '2027-01-16T05:00:00Z', venue: 'The GLC', city: 'Whistler, BC' },
  tickets: [
    { code: 'AAAAAAAAAAAAAAAAAAAA', tierName: 'Early bird' },
    { code: 'BBBBBBBBBBBBBBBBBBBB', tierName: 'Early bird' },
  ],
  totalCents: 5200,
  refundPolicy: 'All sales are final.',
  supportEmail: 'hello@cirque.example',
}

describe('ticketEmail', () => {
  it('has a subject naming the event and order', () => {
    expect(ticketEmail(input).subject).toBe('Your tickets: Night Circus (CQ-ABC234)')
  })

  it('includes one QR image per ticket, the order link, total and policy', () => {
    const { html, text } = ticketEmail(input)
    expect(html.match(/<img /g)).toHaveLength(2)
    expect(html).toContain('https://cirque.example/tickets/qr/AAAAAAAAAAAAAAAAAAAA')
    expect(html).toContain('https://cirque.example/tickets/order/TOKEN123')
    expect(html).toContain('$52.00')
    expect(html).toContain('All sales are final.')
    expect(text).toContain('Ticket 2 (Early bird): BBBBBBBBBBBBBBBBBBBB')
    // Event time is in Whistler time, so 05:00 UTC is the evening before.
    expect(text).toMatch(/January 15, 2027/)
  })

  it('escapes names so a buyer cannot inject HTML', () => {
    const { html } = ticketEmail(input)
    expect(html).toContain('Ada &lt;script&gt;')
    expect(html).not.toContain('Ada <script>')
  })

  it('links to the stamp card only when there is one', () => {
    expect(ticketEmail(input).html + ticketEmail(input).text).not.toContain('stamp')
    const stampCardUrl = 'https://cirque.example/stamps/1-abc'
    const { html, text } = ticketEmail({ ...input, stampCardUrl })
    expect(html).toContain(`href="${stampCardUrl}"`)
    expect(text).toContain(`Your stamp card: ${stampCardUrl}`)
  })

  it('offers Apple Wallet for each ticket only when it is set up', () => {
    expect(ticketEmail(input).html).not.toContain('Apple Wallet')
    expect(ticketEmail(input).text).not.toContain('Apple Wallet')
    const { html, text } = ticketEmail({ ...input, appleWallet: true })
    expect(html).toContain('href="https://cirque.example/tickets/wallet/AAAAAAAAAAAAAAAAAAAA"')
    expect(html).toContain('href="https://cirque.example/tickets/wallet/BBBBBBBBBBBBBBBBBBBB"')
    expect(text).toContain('add them to Apple Wallet')
  })
})
