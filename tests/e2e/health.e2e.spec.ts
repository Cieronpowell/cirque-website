import { expect, test } from '@playwright/test'

test('the health check answers an uptime monitor, by GET and by HEAD', async ({ request }) => {
  const res = await request.get('/api/health')
  expect(res.status()).toBe(200)
  expect(await res.json()).toEqual({ ok: true })
  expect(res.headers()['cache-control']).toContain('no-store')
  expect((await request.head('/api/health')).status()).toBe(200)
})
