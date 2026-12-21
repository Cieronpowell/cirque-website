import { describe, expect, it } from 'vitest'

import { canUseAppleWallet } from '@/lib/wallet/device'
import { ticketPass, type TicketPassInput } from '@/lib/wallet/pass'

const input: TicketPassInput = {
  passTypeId: 'pass.com.cirquewhis.ticket',
  teamId: 'TEAM123456',
  code: 'AAAAAAAAAAAAAAAAAAAA',
  tierName: 'Early bird',
  holderName: 'Ada Lovelace',
  orderNumber: 'CQ-ABC234',
  // 10 pm on Thursday July 15 in Whistler.
  event: { title: 'Night Circus', date: '2027-07-16T05:00:00.000Z', venue: 'The GLC', address: '4165 Springs Lane', city: 'Whistler, BC' },
  refundPolicy: 'All sales are final.',
  supportEmail: 'hello@cirque.example',
}

describe('ticketPass', () => {
  it('carries the same QR code as the email, and one pass per ticket', () => {
    const pass = ticketPass(input)
    expect(pass.serialNumber).toBe(input.code)
    expect(pass.barcodes).toEqual([
      { format: 'PKBarcodeFormatQR', message: input.code, messageEncoding: 'iso-8859-1', altText: input.code },
    ])
  })

  it('shows the date and time in Whistler, whatever zone the phone is in', () => {
    const { eventTicket: t } = ticketPass(input)
    expect(t.headerFields[0].label).toMatch(/^Thu/)
    expect(t.headerFields[0].value).toMatch(/^Jul\.? 15$/)
    expect(t.secondaryFields.find((f) => f.key === 'starts')?.value).toMatch(/^10:00/)
    expect(t.backFields.find((f) => f.key === 'where')?.value).toBe('The GLC, 4165 Springs Lane, Whistler, BC')
  })

  it('is on the Lock Screen from 3 hours before and expires 6 hours after the end, with no milliseconds', () => {
    const pass = ticketPass(input)
    expect(pass.relevantDate).toBe('2027-07-16T05:00:00Z')
    expect(pass.relevantDates).toEqual([{ startDate: '2027-07-16T02:00:00Z', endDate: '2027-07-16T11:00:00Z' }])
    expect(pass.expirationDate).toBe('2027-07-16T11:00:00Z')
    const long = ticketPass({ ...input, event: { ...input.event, endDate: '2027-07-17T10:00:00.000Z' } })
    expect(long.expirationDate).toBe('2027-07-17T16:00:00Z')
  })

  it('leaves out fields with nothing in them', () => {
    const t = ticketPass({ ...input, holderName: '', supportEmail: null, event: { title: 'TBA night', date: input.event.date } }).eventTicket
    const all = Object.values(t).flat()
    expect(all.every((f) => f.value)).toBe(true)
    expect(all.map((f) => f.key)).not.toEqual(expect.arrayContaining(['venue']))
    expect(all.some((f) => ['name', 'support', 'where'].includes(f.key))).toBe(false)
  })
})

describe('canUseAppleWallet', () => {
  it.each([
    ['iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', true],
    ['iPad or Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', true],
    ['Android', 'Mozilla/5.0 (Linux; Android 15; Pixel 9)', false],
    ['Windows', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', false],
    ['nothing', null, false],
  ])('%s', (_name, ua, expected) => expect(canUseAppleWallet(ua)).toBe(expected))
})
