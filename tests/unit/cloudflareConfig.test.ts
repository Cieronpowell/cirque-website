import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import {
  deployTarget,
  isMissingBucketError,
  parseAllSecrets,
  patchDatabaseId,
  resourcesFor,
  workerSecrets,
} from '../../scripts/cloudflare/config.mjs'

const real = readFileSync('wrangler.jsonc', 'utf8')

describe('resourcesFor (real wrangler.jsonc)', () => {
  it('reads production', () => {
    expect(resourcesFor(real, '')).toMatchObject({ workerName: 'cirque-website', database: 'cirque', bucket: 'cirque-media' })
  })
  it('reads the dev site', () => {
    expect(resourcesFor(real, 'dev')).toMatchObject({ workerName: 'cirque-website-dev', database: 'cirque-dev', bucket: 'cirque-media-dev' })
  })
  it('keeps the test environment local-only, separate and off the real domain', () => {
    const t = resourcesFor(real, 'test')
    expect(t.database).toBe('cirque-test')
    expect(t.remote).toBeFalsy()
    expect(t.routes).toEqual([])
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

describe('deployTarget', () => {
  it('sends master to production (top-level wrangler config)', () => {
    expect(deployTarget('master')).toMatchObject({ env: '', site: 'production', suffix: 'PRODUCTION' })
  })
  it('sends develop to the dev site', () => {
    expect(deployTarget('develop')).toMatchObject({ env: 'dev', site: 'dev', suffix: 'DEV' })
  })
  it.each(['feature/x', 'main', '', undefined])('never deploys %s', (ref) => {
    expect(deployTarget(ref as string)).toBeNull()
  })
  it('every target matches a real wrangler environment', () => {
    for (const ref of ['master', 'develop']) {
      expect(resourcesFor(real, deployTarget(ref)!.env).database).toBeTruthy()
    }
  })
})

describe('workerSecrets', () => {
  const list = [
    { name: 'PAYLOAD_SECRET', required: true },
    { name: 'SQUARE_TOKEN', required: false },
  ]
  it('picks the values for the right site', () => {
    const all = { PAYLOAD_SECRET_DEV: 'd', PAYLOAD_SECRET_PRODUCTION: 'p', SQUARE_TOKEN_DEV: 's' }
    expect(workerSecrets(all, 'DEV', list)).toEqual({ PAYLOAD_SECRET: 'd', SQUARE_TOKEN: 's' })
    expect(workerSecrets(all, 'PRODUCTION', list)).toEqual({ PAYLOAD_SECRET: 'p' })
  })
  it('never falls back to the dev value for production', () => {
    expect(() => workerSecrets({ PAYLOAD_SECRET_DEV: 'd' }, 'PRODUCTION', list)).toThrow(
      /PAYLOAD_SECRET_PRODUCTION/,
    )
  })
  it('requires PAYLOAD_SECRET by default', () => {
    expect(() => workerSecrets({}, 'DEV')).toThrow(/PAYLOAD_SECRET_DEV/)
  })
})

describe('isMissingBucketError', () => {
  it('recognises wrangler output for a missing bucket', () => {
    expect(isMissingBucketError("✘ [ERROR] The specified bucket does not exist. [code: 10006]")).toBe(true)
  })
  it('does not treat auth errors as missing', () => {
    expect(isMissingBucketError('Authentication error [code: 10000]')).toBe(false)
  })
})

describe('ticketing Worker secrets', () => {
  it('ships the Square, Resend and Apple Wallet keys as optional secrets', async () => {
    const { WORKER_SECRETS } = await import('../../scripts/cloudflare/config.mjs')
    for (const name of ['SQUARE_ACCESS_TOKEN', 'SQUARE_LOCATION_ID', 'SQUARE_APPLICATION_ID', 'SQUARE_WEBHOOK_SIGNATURE_KEY', 'RESEND_API_KEY', 'APPLE_PASS_CERT', 'APPLE_PASS_KEY', 'APPLE_WWDR_CERT']) {
      expect(WORKER_SECRETS).toContainEqual({ name, required: false })
    }
  })
})

describe('never printing secret values', () => {
  it('reports bad JSON without quoting it', () => {
    let message = ''
    try {
      parseAllSecrets('{"PAYLOAD_SECRET_DEV": "hunter2-super-secret"')
    } catch (e) {
      message = (e as Error).message
    }
    expect(message).toMatch(/not valid JSON/)
    expect(message).not.toContain('hunter2')
  })
  it('names missing secrets but never shows present values', () => {
    let message = ''
    try {
      workerSecrets({ PAYLOAD_SECRET_DEV: 'hunter2' }, 'PRODUCTION')
    } catch (e) {
      message = (e as Error).message
    }
    expect(message).toContain('PAYLOAD_SECRET_PRODUCTION')
    expect(message).not.toContain('hunter2')
  })
})
