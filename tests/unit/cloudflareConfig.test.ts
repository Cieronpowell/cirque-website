import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { patchDatabaseId, resourcesFor } from '../../scripts/cloudflare/config.mjs'

const real = readFileSync('wrangler.jsonc', 'utf8')

describe('resourcesFor (real wrangler.jsonc)', () => {
  it('reads production', () => {
    expect(resourcesFor(real, '')).toEqual({ workerName: 'cirque-website', database: 'cirque', bucket: 'cirque-media' })
  })
  it('reads the dev site', () => {
    expect(resourcesFor(real, 'dev')).toEqual({ workerName: 'cirque-website-dev', database: 'cirque-dev', bucket: 'cirque-media-dev' })
  })
  it('keeps the test environment local-only and separate', () => {
    const t = resourcesFor(real, 'test')
    expect(t.database).toBe('cirque-test')
    expect(real).not.toMatch(/"cirque-test",\s*"database_id":[^\n]*\n\s*"migrations_dir":[^\n]*\n\s*"remote": true/)
  })
  it('throws for an unknown environment', () => {
    expect(() => resourcesFor(real, 'nope')).toThrow(/nope/)
  })
})

describe('patchDatabaseId', () => {
  it('changes only the named database id', () => {
    const out = patchDatabaseId(real, 'cirque-dev', 'abc-123')
    expect(resourcesFor(out, 'dev').database).toBe('cirque-dev')
    expect(out).toMatch(/"database_name": "cirque-dev",\s*"database_id": "abc-123"/)
    expect(out).toMatch(/"database_name": "cirque",\s*\/\/[^\n]*\n\s*"database_id": "0{8}-/)
  })
  it('handles the production database with a comment in between', () => {
    expect(patchDatabaseId(real, 'cirque', 'prod-id')).toMatch(/"database_id": "prod-id"/)
  })
  it('throws when the database is missing', () => {
    expect(() => patchDatabaseId(real, 'missing', 'x')).toThrow(/missing/)
  })
})
