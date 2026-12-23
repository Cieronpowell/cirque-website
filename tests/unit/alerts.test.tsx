import { render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'

const field = vi.hoisted(() => ({ link: undefined as string | undefined }))
vi.mock('@payloadcms/ui', () => ({
  useFormFields: (pick: (state: [Record<string, { value?: string }>]) => unknown) => pick([{ link: { value: field.link } }]),
}))

import { AlertLink } from '@/components/admin/AlertLink'
import { MAX_PROBLEMS, problemItems } from '@/lib/admin/home'
import { MAX_IN_EMAIL, alertEmail } from '@/lib/alerts/email'
import { CRON_PATHS, runCronJobs } from '@/lib/cronJobs'
import { cronToken } from '@/lib/cronAuth'
import { SquareError, isSquareFault } from '@/lib/ticketing/square'

const site = 'https://cirque.test'

describe('alertEmail', () => {
  it('puts one problem in the subject, with what to do and a link', () => {
    const mail = alertEmail(site, [{ title: 'Order C-1: the refund failed', detail: 'Refund it in Square.', link: '/admin/collections/orders/1' }])
    expect(mail.subject).toBe('Site problem: Order C-1: the refund failed')
    expect(mail.text).toContain('Refund it in Square.\nhttps://cirque.test/admin/collections/orders/1')
    expect(mail.text).toContain('https://cirque.test/admin/collections/alerts')
  })
  it('counts several, and only spells out the first ones', () => {
    const mail = alertEmail(site, Array.from({ length: MAX_IN_EMAIL + 3 }, (_, i) => ({ title: `Problem no. ${i + 1}.` })))
    expect(mail.subject).toBe(`${MAX_IN_EMAIL + 3} problems on the Cirque site`)
    expect(mail.text).toContain(`Problem no. ${MAX_IN_EMAIL}.`)
    expect(mail.text).not.toContain(`Problem no. ${MAX_IN_EMAIL + 1}.`)
    expect(mail.text).toContain('And 3 more.')
  })
})

describe('problemItems', () => {
  it('links each problem, and counts the rest when there are lots', () => {
    const alerts = Array.from({ length: MAX_PROBLEMS }, (_, i) => ({ id: i, title: `P${i}` }))
    expect(problemItems(alerts)).toHaveLength(MAX_PROBLEMS)
    expect(problemItems(alerts)[0]).toEqual({ kind: 'Problem', text: 'P0', href: '/admin/collections/alerts/0', action: 'Take a look' })
    expect(problemItems(alerts, 300).at(-1)).toMatchObject({ text: 'And 295 more.', href: '/admin/collections/alerts' })
    expect(problemItems([])).toEqual([])
  })
})

describe('isSquareFault', () => {
  it('blames Square or our keys, never a declined card', () => {
    expect(isSquareFault(new TypeError('fetch failed'))).toBe(true)
    for (const status of [401, 403, 429, 500, 503]) expect(isSquareFault(new SquareError('x', status)), String(status)).toBe(true)
    for (const status of [400, 402, 404]) expect(isSquareFault(new SquareError('x', status)), String(status)).toBe(false)
  })
})

describe('AlertLink', () => {
  it('links to the order or event, and only inside the admin', () => {
    field.link = '/admin/collections/orders/4'
    const { unmount } = render(<AlertLink />)
    expect(screen.getByRole('link', { name: 'Go to it' }).getAttribute('href')).toBe('/admin/collections/orders/4')
    unmount()
    for (const link of [undefined, 'https://evil.test']) {
      field.link = link
      const { container } = render(<AlertLink />)
      expect(container.innerHTML).toBe('')
    }
  })
})

describe('runCronJobs', () => {
  afterEach(() => vi.restoreAllMocks())

  it('runs every job with the token, even after one fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const seen: Request[] = []
    await runCronJobs({ PAYLOAD_SECRET: 's', SITE_URL: `${site}/` }, async (r) => {
      seen.push(r)
      if (seen.length === 1) throw new Error('boom')
      return new Response('no', { status: 500 })
    })
    expect(seen.map((r) => r.url)).toEqual(CRON_PATHS.map((p) => `${site}${p}`))
    expect(seen.map((r) => r.method)).toEqual(CRON_PATHS.map(() => 'POST'))
    expect(seen[1].headers.get('authorization')).toBe(`Cron ${await cronToken('s')}`)
    expect(error).toHaveBeenCalledTimes(CRON_PATHS.length)
  })
  it('does nothing without the secret', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const send = vi.fn()
    await runCronJobs({}, send)
    expect(send).not.toHaveBeenCalled()
  })
})

describe('wrangler.jsonc', () => {
  it('lets the live and dev sites send alerts, but never the tests', () => {
    const config = readFileSync('wrangler.jsonc', 'utf8')
    const [live, rest] = config.split('"test": {')
    const [test, dev] = rest.split('"dev": {')
    expect(live).toContain('"ALERT_EMAIL"')
    expect(dev).toContain('"ALERT_EMAIL"')
    expect(test).not.toContain('send_email')
  })
})
