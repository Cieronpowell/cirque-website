import { describe, expect, it } from 'vitest'

import { lineLabel, merchEmail, type MerchEmailInput } from '@/lib/merch/email'

const input: MerchEmailInput = {
  siteUrl: 'https://cirque.test',
  orderNumber: 'CM-ABC234',
  accessToken: 'TOKEN',
  buyerName: '<b>Ada</b>',
  items: [
    { name: 'Tee', size: 'M', quantity: 2, unitPrice: 4000 },
    { name: 'Toque', size: 'One size', quantity: 1, unitPrice: 3000 },
  ],
  shipping: 0,
  totalCents: 11000,
  pickup: { event: 'Night Circus', when: 'Friday', where: 'The GLC', note: 'Merch table' },
  policy: 'Final sale.',
  supportEmail: 'help@cirque.test',
}

describe('merchEmail', () => {
  it('lists the order, where to collect it and the link', () => {
    const { subject, text, html } = merchEmail(input)
    expect(subject).toBe('Your merch order CM-ABC234')
    for (const part of ['2 × Tee (M): $80.00', '1 × Toque: $30.00', 'Total paid: $110.00', 'Night Circus', 'Merch table', 'https://cirque.test/merch/order/TOKEN', 'Final sale.'])
      expect(text).toContain(part)
    expect(html).toContain('&lt;b&gt;Ada&lt;/b&gt;')
    expect(html).not.toContain('<b>Ada')
    expect(text).not.toContain('Delivery')
  })

  it('shows the address and delivery price when delivered', () => {
    const { text } = merchEmail({ ...input, pickup: null, shipTo: '1 Village Stroll, Whistler', shipping: 1500 })
    expect(text).toContain("We'll deliver it to\n1 Village Stroll, Whistler")
    expect(text).toContain('Delivery: $15.00')
    expect(text).not.toContain('Pick it up')
  })

  it('leaves "One size" off', () => {
    expect(lineLabel({ name: 'Toque', size: 'One size', quantity: 1 })).toBe('1 × Toque')
  })
})
