import { afterEach, expect, it, vi } from 'vitest'

import { testOutbox } from '@/lib/testOutbox'

const send = () => testOutbox('http://localhost:4010')({} as never).sendEmail({ to: 'fan@example.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi', replyTo: 'help@example.com' })
afterEach(() => vi.unstubAllGlobals())

it('hands the email to the stand-in server', async () => {
  const fetch = vi.fn(async (_url: string, _init: { body: string }) => new Response())
  vi.stubGlobal('fetch', fetch)
  await send()
  expect(fetch.mock.calls[0][0]).toBe('http://localhost:4010/emails')
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ to: 'fan@example.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi', replyTo: 'help@example.com' })
})

it('fails like a real email service when it is refused', async () => {
  vi.stubGlobal('fetch', async () => new Response(null, { status: 500 }))
  await expect(send()).rejects.toThrow('500')
})
