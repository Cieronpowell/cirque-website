import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

import { LIFECYCLE_RULES, LOCK_RULES } from '../../scripts/cloudflare/backupRules.mjs'
import { resourcesFor } from '../../scripts/cloudflare/config.mjs'
import { backupInfo, backupKey, countQueries, dropStatements, restoreSql, safeError } from '../../scripts/cloudflare/restorePlan.mjs'
import { dailyKey, monthlyKey } from '@/lib/backups/database'
import { insertStatements } from '@/lib/backups/dump'
import { backupWarning, checkBackups } from '@/lib/backups/health'
import { cronToken } from '@/lib/cronAuth'
import { CRON_JOBS, runCronJobs } from '@/lib/cronJobs'

const bytes = (s: string) => new TextEncoder().encode(s).length

describe('insertStatements', () => {
  it('writes a normal row as one statement', () => {
    expect(insertStatements('events', ['id', 'title'], ['1', "'It''s on'"])).toEqual([
      `INSERT INTO "events" ("id","title") VALUES (1,'It''s on');`,
    ])
  })

  it('splits a row too long for D1, without cutting a character or a quote in half', () => {
    const text = `${"it's 🎪 ".repeat(800)}end`
    const out = insertStatements('pages', ['id', 'body', 'title'], ['7', `'${text.replaceAll("'", "''")}'`, "'About'"], 2000)
    expect(out.length).toBeGreaterThan(4)
    for (const s of out) expect(bytes(s)).toBeLessThanOrEqual(2000)
    expect(out[0]).toBe(`INSERT INTO "pages" ("id","body","title") VALUES (7,'','About');`)
    const added = out.slice(1).map((s) => /\|\| '(.*)' WHERE "id" = 7;$/s.exec(s)![1].replaceAll("''", "'"))
    expect(added.join('')).toBe(text)
  })

  it('fails loudly rather than leave a row out', () => {
    expect(() => insertStatements('odd', ['body'], [`'${'x'.repeat(3000)}'`], 2000)).toThrow(/too long/)
  })
})

describe('backupWarning', () => {
  const now = new Date('2027-01-10T19:00:00Z') // late morning in Whistler
  const fresh = '2027-01-10T18:00:00Z'

  const db = (day: string, bytes = 1000) => ({ day, bytes })

  it('says nothing while last night or the night before is saved', () => {
    expect(backupWarning(db('2027-01-10'), fresh, now)).toBeNull()
    expect(backupWarning(db('2027-01-09'), fresh, now)).toBeNull()
  })
  it('counts days by the clock in Whistler', () => {
    // Late on the 10th there, already the 11th in UTC.
    expect(backupWarning(db('2027-01-09'), fresh, new Date('2027-01-11T05:00:00Z'))).toBeNull()
  })
  it('warns when the database or the photos have been missed', () => {
    expect(backupWarning(null, null, now)?.text).toMatch(/No backup/)
    expect(backupWarning(db('2027-01-07'), fresh, now)).toMatchObject({ kind: 'Backups', text: "The database hasn't been backed up for 3 days." })
    expect(backupWarning(db('2027-01-10'), null, now)?.text).toMatch(/Not every photo/)
    expect(backupWarning(db('2027-01-10'), '2027-01-06T20:00:00Z', now)?.text).toMatch(/photos haven't been backed up for 4 days/)
  })
  it('warns while there is still room, when the database is getting too big to copy in one go', () => {
    expect(backupWarning(db('2027-01-10', 16_000_000), fresh, now)?.text).toMatch(/getting big/)
  })
  it('warns, and never breaks Home, when the backups cannot be read', async () => {
    const broken = { list: () => Promise.reject(new Error('down')), get: () => Promise.reject(new Error('down')) }
    expect((await checkBackups(broken as unknown as R2Bucket, now))?.text).toMatch(/couldn't be checked/)
  })
})

describe('hourly jobs', () => {
  const env = { PAYLOAD_SECRET: 's3cret', SITE_URL: 'https://example.com/' }

  it('calls every job with the scheduled job token', async () => {
    const send = vi.fn(async (_request: Request) => new Response('{}'))
    await runCronJobs(env, send)
    expect(send.mock.calls.map(([r]) => [r.method, r.url])).toEqual(CRON_JOBS.map((j) => ['POST', `https://example.com${j.path}`]))
    expect(send.mock.calls[0][0].headers.get('authorization')).toBe(`Cron ${await cronToken('s3cret')}`)
  })
  it('still makes the backup when the job before it fails or throws', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    for (const fail of [() => Promise.resolve(new Response('no', { status: 500 })), () => Promise.reject(new Error('boom'))]) {
      const send = vi.fn((r: Request) => (r.url.endsWith('galleries') ? fail() : Promise.resolve(new Response('{}'))))
      await runCronJobs(env, send)
      expect(send.mock.calls.at(-1)![0].url).toMatch(/cron\/backup$/)
    }
    expect(error).toHaveBeenCalledTimes(2)
    error.mockRestore()
  })
  it('does nothing without the secret', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const send = vi.fn()
    await runCronJobs({}, send)
    expect(send).not.toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe('where backups go', () => {
  const real = readFileSync('wrangler.jsonc', 'utf8')
  it('gives each site its own backup bucket, never its photo bucket', () => {
    const buckets = ['', 'dev', 'test'].map((env) => resourcesFor(real, env))
    expect(buckets.map((b) => b.backupBucket)).toEqual(['cirque-backups', 'cirque-backups-dev', 'cirque-backups-test'])
    expect(buckets.map((b) => b.bucket)).toEqual(['cirque-media', 'cirque-media-dev', 'cirque-media-test'])
  })
  it('only expires and locks database copies, and never deletes one while it is locked', () => {
    expect(LIFECYCLE_RULES.map((r) => r.conditions.prefix)).toEqual(['daily/', 'monthly/'])
    for (const rule of LIFECYCLE_RULES) {
      const lock = LOCK_RULES.find((l) => l.prefix === rule.conditions.prefix)!
      expect(lock.condition.maxAgeSeconds).toBeLessThan(rule.deleteObjectsTransition.condition.maxAge)
    }
  })
  it('restores from the same names the site saves under', () => {
    expect(backupKey('2027-01-31')).toBe(dailyKey('2027-01-31'))
    expect(backupKey('2027-01')).toBe(monthlyKey('2027-01-31'))
  })
  it.each(['', 'latest', '../x', '2027-01-31/../../x', '2027-1-1'])('refuses %j as a backup name', (name) => {
    expect(() => backupKey(name)).toThrow(/date/)
  })
})

describe('restore plan', () => {
  it('drops tables that point at others first', () => {
    const existing = [
      { name: 'events', sql: 'CREATE TABLE `events` (`id` integer)' },
      { name: 'orders', sql: 'CREATE TABLE `orders` (`e` integer, FOREIGN KEY (`e`) REFERENCES `events`(`id`))' },
      { name: 'tickets', sql: 'CREATE TABLE `tickets` (`o` integer, FOREIGN KEY (`o`) REFERENCES `orders`(`id`))' },
    ]
    expect(dropStatements(existing)).toEqual(['DROP TABLE "tickets";', 'DROP TABLE "orders";', 'DROP TABLE "events";'])
  })
  it('copes with tables that point at each other', () => {
    const existing = [
      { name: 'a', sql: 'CREATE TABLE a (x REFERENCES b(id))' },
      { name: 'b', sql: 'CREATE TABLE b (x REFERENCES a(id))' },
    ]
    expect(dropStatements(existing)).toHaveLength(2)
  })
  it('drops views before the tables they read', () => {
    const existing = [
      { type: 'table', name: 'a', sql: 'CREATE TABLE a (x)' },
      { type: 'view', name: 'v', sql: 'CREATE VIEW v AS SELECT x FROM a' },
    ]
    expect(dropStatements(existing)).toEqual(['DROP VIEW "v";', 'DROP TABLE "a";'])
  })
  it('clears the database before loading the backup', () => {
    expect(restoreSql('-- backup', [{ name: 'a', sql: 'CREATE TABLE a (x)' }]).split('\n')).toEqual([
      'PRAGMA defer_foreign_keys=TRUE;',
      'DROP TABLE "a";',
      '-- backup',
    ])
  })
  it('refuses a file the site did not make, without quoting it', () => {
    expect(() => backupInfo('-- fan@example.com\nx')).toThrow(/^This file is not a backup made by the site\.$/)
    expect(backupInfo('-- {"made":"2027","tables":{"a":1}}\nx').tables).toEqual({ a: 1 })
  })
  it('counts tables in groups D1 can answer', () => {
    const queries = countQueries(Array.from({ length: 120 }, (_, i) => `t${i}`))
    expect(queries).toHaveLength(3)
    expect(queries[0].match(/count\(\*\)/g)).toHaveLength(50)
  })
})

describe('customer data stays out of the public run logs', () => {
  it('keeps only error codes from Wrangler', () => {
    const shown = safeError(`near "fan@example.com": syntax error: SQLITE_ERROR [code: 7500]`)
    expect(shown).toBe('SQLITE_ERROR, [code: 7500]')
    expect(safeError('INSERT INTO orders VALUES (fan@example.com)')).toBe('no error code given')
  })
  it('never saves a restore as a run artifact, and asks before replacing anything', () => {
    const workflow = readFileSync('.github/workflows/restore.yml', 'utf8')
    expect(workflow).not.toMatch(/upload-artifact|actions\/cache/)
    expect(workflow).toMatch(/"\$CONFIRM" != "\$SITE"/)
    expect(workflow.indexOf('CONFIRM')).toBeLessThan(workflow.indexOf('actions/checkout'))
    // A restore brings back people who asked to be deleted.
    expect(workflow).toMatch(/delete again anyone who asked/)
  })
})
