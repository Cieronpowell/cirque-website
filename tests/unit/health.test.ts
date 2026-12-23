import type { Payload } from 'payload'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { healthCheck } from '@/lib/health'

const site = (count: () => Promise<unknown>) => async () => ({ count }) as unknown as Payload

describe('healthCheck', () => {
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))
  afterEach(() => vi.restoreAllMocks())

  it('is fine when the database answers, and is never cached', async () => {
    const res = await healthCheck(site(async () => ({ totalDocs: 0 })))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it.each([
    ['the database fails', site(() => Promise.reject(new Error('D1_ERROR: secret detail')))],
    ['the site cannot start', () => Promise.reject(new Error('missing secret key'))],
    ['the database hangs', site(() => new Promise(() => {}))],
  ])('says 503 and gives nothing away when %s', async (_, start) => {
    const res = await healthCheck(start, 20)
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ ok: false })
    expect(console.error).toHaveBeenCalledTimes(1)
  })
})
