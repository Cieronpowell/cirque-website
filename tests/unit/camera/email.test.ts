import { describe, expect, it } from 'vitest'

import { photosEmail } from '@/lib/camera/email'

const input = {
  siteUrl: 'https://cirque.test',
  buyerName: 'Maya <b>',
  event: 'Tom & Jo',
  cameras: [{ code: 'AAA', photos: 12 }],
  deletedOn: new Date('2027-08-01T19:00:00Z'),
}

describe('photosEmail', () => {
  it('links to the camera and says when the photos go', () => {
    const { subject, html, text } = photosEmail(input)
    expect(subject).toBe('Your photos from Tom & Jo are ready')
    for (const body of [html, text]) {
      expect(body).toContain('https://cirque.test/tickets/camera/AAA')
      expect(body).toContain('See your 12 photos')
      expect(body).toMatch(/Aug(ust)? 1/)
      expect(body).not.toContain('friend')
    }
    expect(html).toContain('Maya &lt;b&gt;')
    expect(html).toContain('Tom &amp; Jo')
  })

  it('asks for the other links to be passed on when there are several cameras', () => {
    const { text } = photosEmail({ ...input, cameras: [...input.cameras, { code: 'BBB', photos: 1 }], supportEmail: 'help@cirque.test' })
    expect(text).toContain('Camera 1: 12 photos: https://cirque.test/tickets/camera/AAA')
    expect(text).toContain('Camera 2: 1 photo: https://cirque.test/tickets/camera/BBB')
    expect(text).toContain('send them their link')
    expect(text).toContain('help@cirque.test')
  })
})
