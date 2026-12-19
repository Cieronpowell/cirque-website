import { describe, expect, it } from 'vitest'

import { assertSafeToWipeUsers } from '../helpers/safety'

describe('assertSafeToWipeUsers', () => {
  it('allows the local test database', () => {
    expect(() => assertSafeToWipeUsers({ CLOUDFLARE_ENV: 'test' })).not.toThrow()
  })

  it.each([
    ['no environment set (local default)', {}],
    ['the dev site', { CLOUDFLARE_ENV: 'dev' }],
    ['production (empty env)', { CLOUDFLARE_ENV: '' }],
    ['test env but production mode (remote bindings)', { CLOUDFLARE_ENV: 'test', NODE_ENV: 'production' }],
  ])('refuses %s', (_name, env) => {
    expect(() => assertSafeToWipeUsers(env)).toThrow(/CLOUDFLARE_ENV=test/)
  })
})
