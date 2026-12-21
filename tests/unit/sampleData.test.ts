import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import path from 'node:path'

import {
  SAMPLE_DJS,
  SAMPLE_EMAIL_DOMAIN,
  SAMPLE_IMAGES,
  SAMPLE_PREFIX,
  assertNotProduction,
  buildSampleData,
  nightOf,
  random,
} from '@/seed/sample/data'
import { computeTotals } from '@/lib/ticketing/pricing'

const now = new Date('2026-12-21T03:00:00Z')
const data = buildSampleData(now)
const djKeys = new Set(SAMPLE_DJS.map((d) => d.slug))
const images = new Set(SAMPLE_IMAGES.map((i) => i.file))

describe('sample data', () => {
  it('is the same every time for the same moment', () => {
    expect(buildSampleData(now)).toEqual(data)
  })

  it('has a photo file for every image it uses', () => {
    for (const file of images) {
      expect(existsSync(path.join('src/seed/sample/images', file)), file).toBe(true)
    }
  })

  it('builds past and upcoming events, three featured, and one draft', () => {
    const published = data.events.filter((e) => e.status === 'published')
    expect(published.filter((e) => new Date(e.date) < now)).toHaveLength(10)
    expect(published.filter((e) => new Date(e.date) > now)).toHaveLength(8)
    expect(data.events.filter((e) => e.featured)).toHaveLength(3)
    expect(data.events.filter((e) => e.featured).every((e) => new Date(e.date) > now)).toBe(true)
    expect(data.events.filter((e) => e.status === 'draft')).toHaveLength(1)
  })

  it('gives every event a unique sample slug, so removal never touches real events', () => {
    const slugs = data.events.map((e) => e.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    expect(slugs.every((s) => s.startsWith(SAMPLE_PREFIX))).toBe(true)
  })

  it('only refers to DJs and photos that exist', () => {
    for (const e of data.events) {
      expect(images.has(e.image), e.image).toBe(true)
      for (const k of e.djs) expect(djKeys.has(k), k).toBe(true)
      expect(e.summary.length).toBeLessThanOrEqual(240)
      expect(new Date(e.endDate) > new Date(e.date)).toBe(true)
    }
    for (const img of SAMPLE_IMAGES) for (const k of img.djs) expect(djKeys.has(k), k).toBe(true)
    for (const dj of SAMPLE_DJS) {
      if (dj.photo) expect(images.has(dj.photo)).toBe(true)
      expect(dj.shortBio.length).toBeLessThanOrEqual(200)
    }
    for (const g of data.galleries) for (const p of g.photos) expect(images.has(p.image)).toBe(true)
    for (const m of data.merch) expect(images.has(m.image)).toBe(true)
  })

  it('makes galleries only for past events, with one big enough to page', () => {
    const past = new Set(data.events.filter((e) => new Date(e.endDate) < now).map((e) => e.slug))
    expect(data.galleries.length).toBe(past.size - 1)
    expect(data.galleries.every((g) => past.has(g.eventSlug))).toBe(true)
    expect(Math.max(...data.galleries.map((g) => g.photos.length))).toBeGreaterThan(24)
  })

  it('sells tickets for some past and some upcoming events, within each tier', () => {
    const ticketed = data.events.filter((e) => e.tiers.length)
    expect(ticketed.filter((e) => new Date(e.date) < now)).toHaveLength(3)
    expect(ticketed.filter((e) => new Date(e.date) > now)).toHaveLength(4)
    for (const e of ticketed) {
      for (const t of e.tiers) {
        const sold = data.orders
          .filter((o) => o.eventSlug === e.slug)
          .flatMap((o) => o.tickets)
          .filter((x) => x.tier === t.name).length
        expect(sold).toBeLessThanOrEqual(t.capacity)
      }
    }
  })

  it('prices orders the same way checkout does', () => {
    for (const o of data.orders.filter((x) => x.status !== 'comp')) {
      const [item] = o.items
      const expected = computeTotals(
        [{ tierId: item.tier, name: item.tier, unitPrice: Math.round(item.unitPrice * 100), quantity: item.quantity }],
        o.promoCode ? { discountType: 'percent', amount: 10 } : null,
        { bookingFeePerTicket: 150, gstEnabled: false, gstRate: 5 },
      )
      expect(Math.round(o.total * 100)).toBe(expected.total)
      expect(o.tickets).toHaveLength(item.quantity)
    }
  })

  it('has paid, refunded and comp orders, with refunded tickets void and no check-ins before the doors open', () => {
    const statuses = new Set(data.orders.map((o) => o.status))
    expect(statuses).toEqual(new Set(['paid', 'refunded', 'comp']))
    for (const o of data.orders) {
      expect(o.buyerEmail.endsWith(`@${SAMPLE_EMAIL_DOMAIN}`)).toBe(true)
      expect(new Date(o.paidAt) < now).toBe(true)
      if (o.status === 'refunded') {
        expect(o.tickets.every((t) => t.status === 'void')).toBe(true)
        expect(o.refundedAmount).toBe(o.total)
      }
      if (o.status === 'comp') expect(o.total).toBe(0)
      const event = data.events.find((e) => e.slug === o.eventSlug)!
      for (const t of o.tickets.filter((x) => x.checkedInAt)) {
        expect(new Date(t.checkedInAt!) >= new Date(event.date)).toBe(true)
        expect(new Date(event.date) < now).toBe(true)
      }
    }
  })

  it('adds costs and door takings only for past ticketed events', () => {
    const pastTicketed = new Set(data.events.filter((e) => e.tiers.length && new Date(e.date) < now).map((e) => e.slug))
    expect(data.ledger.length).toBeGreaterThan(0)
    expect(data.ledger.every((l) => pastTicketed.has(l.eventSlug) && l.amount > 0)).toBe(true)
  })

  it('makes unique sample signups', () => {
    const emails = data.subscribers.map((s) => s.email)
    expect(new Set(emails).size).toBe(emails.length)
    expect(emails.every((e) => e.startsWith(SAMPLE_PREFIX) && e.endsWith(`@${SAMPLE_EMAIL_DOMAIN}`))).toBe(true)
  })
})

describe('helpers', () => {
  it('nightOf gives 06:00 UTC the day after the offset (10pm in Whistler)', () => {
    expect(nightOf(now, 0).toISOString()).toBe('2026-12-22T06:00:00.000Z')
    expect(nightOf(now, -3).toISOString()).toBe('2026-12-19T06:00:00.000Z')
  })

  it('random repeats for the same seed and stays in range', () => {
    const a = random(1)
    const b = random(1)
    const xs = Array.from({ length: 50 }, () => a.int(1, 4))
    expect(xs).toEqual(Array.from({ length: 50 }, () => b.int(1, 4)))
    expect(xs.every((x) => x >= 1 && x <= 4)).toBe(true)
  })
})

describe('assertNotProduction', () => {
  it.each([
    ['a local database', {}],
    ['a local copy of production', { CLOUDFLARE_ENV: '' }],
    ['the dev site', { NODE_ENV: 'production', CLOUDFLARE_ENV: 'dev' }],
    ['a local build with LOCAL_BINDINGS', { NODE_ENV: 'production', LOCAL_BINDINGS: '1' }],
  ])('allows %s', (_name, env) => {
    expect(() => assertNotProduction(env)).not.toThrow()
  })

  it.each([
    ['production (empty env)', { NODE_ENV: 'production', CLOUDFLARE_ENV: '' }],
    ['production (no env)', { NODE_ENV: 'production' }],
    ['an unknown env', { NODE_ENV: 'production', CLOUDFLARE_ENV: 'staging' }],
  ])('refuses %s', (_name, env) => {
    expect(() => assertNotProduction(env)).toThrow(/production/)
  })
})
