import { describe, expect, it } from 'vitest'

import { filmLook } from '@/lib/camera/film'
import { cameraOpens, cameraPhase, dateStamp, developsAt, looksLikeJpeg } from '@/lib/camera/rules'

// 9 PM on Sunday 18 July in Whistler (UTC-7), until 2 AM. In summer, because BC's winter clock changed in 2026.
const night = { date: '2027-07-19T04:00:00.000Z', endDate: '2027-07-19T09:00:00.000Z' }

describe('when the camera works', () => {
  it.each([
    ['2027-07-19T02:59:00Z', 'early'],
    ['2027-07-19T03:00:00Z', 'open'],
    ['2027-07-19T08:59:00Z', 'open'],
    ['2027-07-19T09:00:00Z', 'developing'],
    ['2027-07-19T18:59:00Z', 'developing'],
    ['2027-07-19T19:00:00Z', 'ready'],
  ])('at %s it is %s', (at, phase) => {
    expect(cameraPhase(night, new Date(at))).toBe(phase)
  })

  it('develops at the first noon in Whistler after the end', () => {
    expect(developsAt(night).toISOString()).toBe('2027-07-19T19:00:00.000Z')
    // With no end set, a night runs six hours.
    expect(developsAt({ date: night.date }).toISOString()).toBe('2027-07-19T19:00:00.000Z')
    // A day party that ends at 5 PM waits for the next day's noon.
    expect(developsAt({ date: '2027-07-02T20:00:00Z', endDate: '2027-07-03T00:00:00Z' }).toISOString()).toBe('2027-07-03T19:00:00.000Z')
    // Exactly at noon counts as over by the next one.
    expect(developsAt({ date: '2027-07-19T14:00:00Z', endDate: '2027-07-19T19:00:00Z' }).toISOString()).toBe('2027-07-20T19:00:00.000Z')
  })

  it('opens an hour early, and stamps the Whistler date', () => {
    expect(cameraOpens(night).toISOString()).toBe('2027-07-19T03:00:00.000Z')
    expect(dateStamp(new Date(night.date))).toBe("18 7 '27")
  })
})

describe('looksLikeJpeg', () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, ...Array(100).fill(1), 0xff, 0xd9])
  it('refuses other files and photos cut short', () => {
    expect(looksLikeJpeg(jpeg)).toBe(true)
    expect(looksLikeJpeg(jpeg.slice(0, -2))).toBe(false)
    expect(looksLikeJpeg(new TextEncoder().encode(`<svg>${'x'.repeat(200)}`))).toBe(false)
    expect(looksLikeJpeg(new Uint8Array())).toBe(false)
  })
})

describe('filmLook', () => {
  const plain = (value: number) => new Uint8ClampedArray(60 * 80 * 4).fill(value)
  const mean = (px: Uint8ClampedArray, x: number, y: number) => {
    const sum = [0, 0, 0]
    for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) for (let k = 0; k < 3; k++) sum[k] += px[((y + j) * 60 + x + i) * 4 + k]
    return sum.map((s) => s / 100)
  }
  it('lights the middle, darkens the corners, and warms the colour', () => {
    const px = plain(150)
    filmLook(px, 60, 80, 7)
    const [middle, corner] = [mean(px, 25, 32), mean(px, 0, 70)]
    expect(middle[0]).toBeGreaterThan(corner[0] + 40)
    expect(middle[0]).toBeGreaterThan(middle[2] + 20)
    expect(px[3]).toBe(150)
  })
  it('gives the same photo the same grain, and another photo different grain', () => {
    const [a, b, c] = [plain(120), plain(120), plain(120)]
    filmLook(a, 60, 80, 1)
    filmLook(b, 60, 80, 1)
    filmLook(c, 60, 80, 2)
    expect(a).toEqual(b)
    expect(a).not.toEqual(c)
  })
})
