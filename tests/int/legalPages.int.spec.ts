// @vitest-environment node
import { sql } from '@payloadcms/db-d1-sqlite'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { getLegalPages } from '@/lib/data'
import { defaultLegalEmail, defaultPrivacy, defaultTerms } from '@/lib/legal/defaults'

vi.mock('server-only', () => ({}))

let payload: Payload
const wipe = () =>
  (payload.db as unknown as { drizzle: { run: (q: unknown) => Promise<unknown> } }).drizzle.run(sql`DELETE FROM legal_pages`)

describe('Privacy and terms settings', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    await wipe()
  })
  afterAll(wipe)

  it('shows the starting text in the admin before anything is saved, with the details left blank', async () => {
    const legal = await payload.findGlobal({ slug: 'legal-pages' })
    expect(legal.privacy).toEqual(defaultPrivacy())
    expect(legal.terms).toEqual(defaultTerms())
    expect(legal.email).toBe(defaultLegalEmail)
    expect(legal.legalName).toBeFalsy()
    expect(legal.privacyOfficer).toBeFalsy()
  })

  it('accepts the starting text when it is saved, and keeps edits', async () => {
    const before = await payload.findGlobal({ slug: 'legal-pages' })
    await payload.updateGlobal({ slug: 'legal-pages', data: { privacy: before.privacy, legalName: 'Big Top Events Ltd.' } })
    await payload.updateGlobal({ slug: 'legal-pages', data: { terms: before.privacy } })
    const legal = await getLegalPages()
    expect(legal.legalName).toBe('Big Top Events Ltd.')
    expect(legal.privacy?.root.children).toHaveLength(defaultPrivacy().root.children.length)
    expect(legal.terms?.root.children).toHaveLength(defaultPrivacy().root.children.length)
  })

  it('keeps the draft out of the public API', async () => {
    const res = await handleEndpoints({ config, request: new Request('http://localhost:3000/api/globals/legal-pages') })
    expect(res.status).toBe(403)
  })
})
