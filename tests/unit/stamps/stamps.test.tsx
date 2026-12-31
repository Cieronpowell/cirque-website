import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { StampCard } from '@/components/stamps/StampCard'
import { cardsOf, filledCard } from '@/lib/stamps/card'
import { stampCodeEmail } from '@/lib/stamps/email'
import { promoWords, rewardWords } from '@/lib/stamps/reward'
import { readSignedId, sameSignature, signLink } from '@/lib/signedLink'

const nights = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    eventId: i + 1,
    title: `Night ${i + 1}`,
    date: '2027-01-19T05:00:00.000Z',
    slug: i ? `night-${i + 1}` : null,
    ticketId: 100 + i,
  }))

describe('stamp cards', () => {
  it('starts a new card only once there is a stamp to put on it', () => {
    const sizes = (n: number) => cardsOf(nights(n), 5).map((c) => c.length)
    expect(sizes(0)).toEqual([0])
    expect(sizes(4)).toEqual([4])
    expect(sizes(5)).toEqual([5])
    expect(sizes(6)).toEqual([5, 1])
  })

  it('is filled by the scan that puts the last stamp on, and by no other', () => {
    const filled = nights(10).map((s) => filledCard(nights(10), s.ticketId, 5))
    expect(filled).toEqual([null, null, null, null, 1, null, null, null, null, 2])
    // A second ticket bought by the same person puts no stamp on.
    expect(filledCard(nights(5), 999, 5)).toBeNull()
  })

  it('shows each night, linked when it has a page, and the spots left', () => {
    render(<StampCard number={2} stamps={nights(3)} size={5} />)
    expect(screen.getByRole('region', { name: 'Card 2' }).textContent).toContain('3 of 5')
    // Empty spots are decoration: "3 of 5" already says it.
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/events/night-2', '/events/night-3'])
    // The date in Whistler, not in UTC.
    expect(screen.getAllByText('January 18, 2027')).toHaveLength(3)
  })
})

describe('what a full card gets', () => {
  it('reads as the end of a sentence, for any mix of code and door reward', () => {
    const promo = { percent: 50, tickets: 1 }
    expect(rewardWords({ promo, reward: null })).toBe('50% off your next ticket')
    expect(rewardWords({ promo, reward: 'free coat check' })).toBe('50% off your next ticket, and free coat check')
    expect(rewardWords({ promo: null, reward: 'free coat check' })).toBe('free coat check')
    expect(rewardWords({ promo: null, reward: null })).toBeNull()
    expect(promoWords({ percent: 20, tickets: null }, 'their')).toBe('20% off their next order')
    expect(promoWords({ percent: 20, tickets: 4 })).toBe('20% off up to 4 tickets in your next order')
  })

  it('shows the code on the card, and says when it has been used', () => {
    const earned = { code: 'STAMPS-ABC123', promo: { percent: 50, tickets: 1 }, used: false }
    const { rerender } = render(<StampCard number={1} stamps={nights(5)} size={5} earned={earned} />)
    expect(screen.getByTestId('stamp-code').textContent).toMatch(/50% off your next ticket.*STAMPS-ABC123.*works once/)
    rerender(<StampCard number={1} stamps={nights(5)} size={5} earned={{ ...earned, used: true }} />)
    expect(screen.getByTestId('stamp-code').textContent).toContain('You have used this code.')
    rerender(<StampCard number={1} stamps={nights(5)} size={5} earned={null} />)
    expect(screen.queryByTestId('stamp-code')).toBeNull()
  })

  it('emails the code with how to use it, and escapes the name', () => {
    const mail = stampCodeEmail({ name: 'Ada <b>', code: 'STAMPS-ABC123', promo: { percent: 50, tickets: 1 }, siteUrl: 'https://x.example', cardUrl: 'https://x.example/stamps/1-a' })
    expect(mail.subject).toBe('You filled your stamp card: 50% off your next ticket')
    for (const body of [mail.html, mail.text]) {
      expect(body).toContain('STAMPS-ABC123')
      expect(body).toContain('It works once.')
      expect(body).toContain('https://x.example/stamps/1-a')
    }
    expect(mail.html).toContain('Ada &lt;b&gt;')
  })
})

describe('signed links', () => {
  it('changes with what is signed and with the secret', async () => {
    const a = await signLink('cirque-stamps:1', 's')
    expect(a).toMatch(/^[0-9a-f]{32}$/)
    expect(await signLink('cirque-stamps:1', 's')).toBe(a)
    expect(await signLink('cirque-unsubscribe:1', 's')).not.toBe(a)
    expect(await signLink('cirque-stamps:1', 'other')).not.toBe(a)
    await expect(signLink('x', '')).rejects.toThrow('PAYLOAD_SECRET')
  })

  it('reads only links shaped like ours, and compares the whole signature', () => {
    const signature = 'a'.repeat(32)
    expect(readSignedId(`12-${signature}`)).toEqual({ id: 12, signature })
    for (const bad of [null, 12, '', `x-${signature}`, `12-${signature}a`, '12-abc']) expect(readSignedId(bad)).toBeNull()
    expect(sameSignature(signature, signature)).toBe(true)
    expect(sameSignature(signature, `${'a'.repeat(31)}b`)).toBe(false)
    expect(sameSignature(signature, 'a')).toBe(false)
  })
})
