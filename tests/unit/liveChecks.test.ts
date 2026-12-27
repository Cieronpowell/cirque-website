import { expect, it } from 'vitest'

import { accessHeaders } from '../live/site'

it('sends the Cloudflare Access key only when both halves are set', () => {
  expect(accessHeaders({})).toEqual({})
  expect(accessHeaders({ CF_ACCESS_CLIENT_ID: 'id', CF_ACCESS_CLIENT_SECRET: '' })).toEqual({})
  expect(accessHeaders({ CF_ACCESS_CLIENT_ID: 'id', CF_ACCESS_CLIENT_SECRET: 's' })).toEqual({ 'CF-Access-Client-Id': 'id', 'CF-Access-Client-Secret': 's' })
})
