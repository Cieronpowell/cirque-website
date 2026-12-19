// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'

// Cloudflare Workers cap PBKDF2 at 100,000 iterations. Local workerd doesn't enforce the cap, so
// without these checks a higher count passes every test and only fails on the real site.
const WORKERS_PBKDF2_LIMIT = 100_000

let payload: Payload
const email = `auth-int-${Date.now()}@example.com`

describe('Password hashing on Cloudflare Workers', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    await payload.delete({ collection: 'users', where: { email: { equals: email } } })
  })

  it('uses no more PBKDF2 iterations than Workers allow', () => {
    expect(payload.config.auth.passwordHashIterations).toBeLessThanOrEqual(WORKERS_PBKDF2_LIMIT)
  })

  it('stores new passwords with the Workers-safe hash and can log in with them', async () => {
    const password = 'Int-test-pass-1'
    await payload.create({ collection: 'users', data: { email, password } })

    const { docs } = await payload.find({
      collection: 'users',
      where: { email: { equals: email } },
      showHiddenFields: true,
    })
    expect(docs[0]?.hash).toMatch(/^pbkdf2-sha256-100k-v1:/)

    const login = await payload.login({ collection: 'users', data: { email, password } })
    expect(login.token).toBeTruthy()
  })
})
