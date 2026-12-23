// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getPlatformProxy } from 'wrangler'

import { backUpDatabase } from '@/lib/backups/database'
import { dumpDatabase } from '@/lib/backups/dump'
import { PHOTOS_CHECKED_KEY, backUpPhotos } from '@/lib/backups/photos'
import { backupStores, type BackupStores } from '@/lib/backups/stores'
import { loadHomeData } from '@/lib/admin/homeData'
import { cronToken } from '@/lib/cronAuth'
import config from '@/payload.config'

let payload: Payload
let stores: BackupStores
const tag = `bak-${Date.now()}`
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
)
// Everything awkward to write in SQL: quotes, new lines, semicolons, comments, emoji.
const awkward = `It's "on"; -- not a comment\n/* 🎪 */ \`x\``
const longText = `${"Don't stop ".repeat(12_000)}🎪`

const switchBackups = (on: boolean) => payload.updateGlobal({ slug: 'feature-flags', data: { enabled: on ? ['backups'] : [] } })

const emptyBackups = async () => {
  const { objects } = await stores.backups.list()
  if (objects.length) await stores.backups.delete(objects.map((o) => o.key))
}
const keys = async (bucket: R2Bucket, prefix: string) => (await bucket.list({ prefix })).objects.map((o) => o.key)
const text = async (key: string) => gunzipSync(Buffer.from(await (await stores.backups.get(key))!.arrayBuffer())).toString('utf8')
const body = (sql: string) => sql.slice(sql.indexOf('\n'))

const runJob = async (authorization?: string) => {
  const res = await handleEndpoints({
    config,
    request: new Request('http://localhost:3000/api/cron/backup', { method: 'POST', headers: authorization ? { authorization } : {} }),
  })
  return { status: res.status, body: await res.json() }
}

describe('backups', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    stores = backupStores(payload)
    await emptyBackups()
    const venue = await payload.create({ collection: 'venues', data: { name: `Venue ${tag}`, slug: tag } })
    const event = await payload.create({
      collection: 'events',
      data: { title: `${awkward} ${tag}`, date: new Date().toISOString(), category: 'club-nights', venue: venue.id, _status: 'draft' },
    })
    // Longer than D1 takes in one statement. Written directly, as the form limits this field.
    await stores.db.prepare('UPDATE events SET summary = ? WHERE id = ?').bind(longText, event.id).run()
  })
  afterAll(async () => {
    await payload.delete({ collection: 'events', where: { title: { contains: tag } } })
    await payload.delete({ collection: 'venues', where: { slug: { equals: tag } } })
    await payload.delete({ collection: 'media', where: { alt: { contains: tag } } })
    await switchBackups(false)
    await emptyBackups()
  })

  it('makes the first backup straight away, then one a night after 4 AM in Whistler', async () => {
    expect(await backUpDatabase(stores, new Date('2027-01-31T20:00:00Z'))).toBe('daily/2027-01-31.sql.gz')
    expect(await backUpDatabase(stores, new Date('2027-01-31T21:00:00Z'))).toBeNull()
    expect(await backUpDatabase(stores, new Date('2027-02-01T10:30:00Z'))).toBeNull() // still night there
    expect(await backUpDatabase(stores, new Date('2027-02-01T13:00:00Z'))).toBe('daily/2027-02-01.sql.gz')
    expect(await backUpDatabase(stores, new Date('2027-02-02T12:00:00Z'))).toBe('daily/2027-02-02.sql.gz')
    expect(await keys(stores.backups, 'daily/')).toHaveLength(3)
    expect(await keys(stores.backups, 'monthly/')).toEqual(['monthly/2027-01.sql.gz', 'monthly/2027-02.sql.gz'])
    // February's copy is the one from the 1st: it is never replaced.
    expect(await text('monthly/2027-02.sql.gz')).toBe(await text('daily/2027-02-01.sql.gz'))
    await emptyBackups()
  })

  it('restores to exactly what was backed up, over whatever is there', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'restore-test-'))
    const wranglerDir = path.join(dir, 'state')
    const local = () => getPlatformProxy<CloudflareEnv>({ environment: 'test', persist: { path: path.join(wranglerDir, 'v3') } })
    const restore = (backup: string) =>
      spawnSync('node', ['scripts/cloudflare/restore.mjs'], {
        encoding: 'utf8',
        env: { ...process.env, CLOUDFLARE_ENV: 'test', BACKUP: backup, RESTORE_LOCAL_DIR: wranglerDir, TMPDIR: dir },
      })
    try {
      await backUpDatabase(stores, new Date('2027-03-05T20:00:00Z'))
      const saved = await text('daily/2027-03-05.sql.gz')

      let site = await local()
      await site.env.BACKUPS.put('daily/2027-03-05.sql.gz', await (await stores.backups.get('daily/2027-03-05.sql.gz'))!.arrayBuffer())
      // A damaged site: a table the backup doesn't know, linked to one it does.
      await site.env.D1.exec('CREATE TABLE events (id integer PRIMARY KEY, wrong text)')
      await site.env.D1.exec('CREATE TABLE newer (id integer PRIMARY KEY, e integer REFERENCES events(id))')
      await site.env.D1.exec('CREATE VIEW old_view AS SELECT id FROM events')
      await site.env.D1.exec('INSERT INTO events VALUES (1, 1)')
      await site.env.D1.exec('INSERT INTO newer VALUES (1, 1)')
      await site.dispose()

      const first = restore('2027-03-05')
      expect(first.stderr).toBe('')
      expect(first.stdout).toMatch(/All \d+ tables match the backup/)
      // Nothing from inside the backup is printed, and no copy of it is left behind.
      expect(first.stdout).not.toContain(tag)
      expect(readdirSync(dir).filter((f) => f.startsWith('cirque-restore-'))).toEqual([])

      site = await local()
      const again = await dumpDatabase(site.env.D1, new Date())
      expect(body(again.sql)).toBe(body(saved))
      const event = await site.env.D1.prepare('SELECT title, summary FROM events WHERE title LIKE ?').bind(`%${tag}`).first()
      expect(event).toEqual({ title: `${awkward} ${tag}`, summary: longText })
      expect((await site.env.D1.prepare('PRAGMA foreign_key_check').all()).results).toEqual([])
      await site.dispose()

      // And over a full, working site.
      expect(restore('2027-03-05').status).toBe(0)

      const missing = restore('2027-03-06')
      expect(missing.status).toBe(1)
      expect(missing.stderr).toMatch(/^Fetching the backup failed/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
      await emptyBackups()
    }
  }, 120_000)

  it('copies each photo once, copies it again if it changes, and keeps the copy when it is deleted', async () => {
    const doc = await payload.create({
      collection: 'media',
      data: { alt: `one ${tag}` },
      file: { data: png, mimetype: 'image/png', name: `${tag}-one.png`, size: png.length },
    })
    const name = doc.filename!
    const copied = async () => Buffer.from(await (await stores.backups.get(`photos/${name}`))!.arrayBuffer())

    expect((await backUpPhotos(stores)).saved).toBeGreaterThan(0)
    expect(await copied()).toEqual(png)
    expect((await stores.backups.head(`photos/${name}`))!.httpMetadata?.contentType).toBe('image/png')
    expect(await backUpPhotos(stores)).toEqual({ saved: 0, putBack: 0, left: 0 })

    // Lost from the site's storage, but still in the library: it comes back.
    await stores.photos.delete(name)
    expect(await backUpPhotos(stores)).toEqual({ saved: 0, putBack: 1, left: 0 })
    expect(Buffer.from(await (await stores.photos.get(name))!.arrayBuffer())).toEqual(png)

    // Deleted from the library in the middle of a run: not put back.
    await stores.photos.delete(name)
    const deletedMidRun = {
      ...stores,
      db: { prepare: (sql: string) => stores.db.prepare(sql.startsWith('SELECT 1 ') ? `${sql} AND 0` : sql) } as D1Database,
    }
    await backUpPhotos(deletedMidRun)
    expect(await stores.photos.head(name)).toBeNull()

    await stores.photos.put(name, 'changed')
    await backUpPhotos(stores)
    expect((await copied()).toString()).toBe('changed')

    // Deleted on purpose: stays deleted on the site, and the copy is kept.
    await payload.delete({ collection: 'media', id: doc.id })
    expect((await backUpPhotos(stores)).putBack).toBe(0)
    expect(await stores.photos.head(name)).toBeNull()
    expect(await stores.backups.head(`photos/${name}`)).not.toBeNull()
  })

  it('carries on next time when there are too many photos for one go', async () => {
    await emptyBackups()
    const extra = [1, 2, 3].map((n) => `${tag}-many-${n}.txt`)
    for (const key of extra) await stores.photos.put(key, key)
    try {
      const first = await backUpPhotos(stores, new Date(), 2)
      expect(first).toMatchObject({ saved: 2 })
      expect(first.left).toBeGreaterThan(0)
      expect(await stores.backups.head(PHOTOS_CHECKED_KEY)).toBeNull()
      expect((await backUpPhotos(stores)).left).toBe(0)
      expect(await stores.backups.head(PHOTOS_CHECKED_KEY)).not.toBeNull()
    } finally {
      await stores.photos.delete(extra)
      await emptyBackups()
    }
  })

  it('runs only for the scheduled job, and only while the feature is on', async () => {
    const token = `Cron ${await cronToken(process.env.PAYLOAD_SECRET!)}`
    await switchBackups(true)
    expect((await runJob()).status).toBe(401)
    expect((await runJob('Cron wrong')).status).toBe(401)
    expect(await keys(stores.backups, '')).toEqual([])

    await switchBackups(false)
    expect(await runJob(token)).toEqual({ status: 200, body: { ok: true, off: true } })
    expect(await keys(stores.backups, '')).toEqual([])
    expect((await loadHomeData(payload)).needsYou.map((n) => n.kind)).not.toContain('Backups')

    await switchBackups(true)
    // On, but nothing saved yet: Home says so until the job has run.
    expect((await loadHomeData(payload)).needsYou[0]).toMatchObject({ kind: 'Backups', text: expect.stringMatching(/No backup/) })
    const done = await runJob(token)
    expect(done).toMatchObject({ status: 200, body: { ok: true, database: expect.stringMatching(/^daily\//), photos: { left: 0 } } })
    expect((await loadHomeData(payload)).needsYou.map((n) => n.kind)).not.toContain('Backups')
  })

  it('raises a problem when a backup fails, still does the other one, and closes it once it works', async () => {
    await payload.updateGlobal({ slug: 'feature-flags', data: { enabled: ['backups', 'problemAlerts'] } })
    const token = `Cron ${await cronToken(process.env.PAYLOAD_SECRET!)}`
    const where = { key: { equals: 'database-backup' } }
    const problem = async () => (await payload.find({ collection: 'alerts', where, sort: '-createdAt' })).docs[0]
    const custom = payload.config.custom as { backupStores: () => BackupStores }
    const real = custom.backupStores
    await emptyBackups()
    try {
      // Only the copy of the tables fails.
      custom.backupStores = () => ({
        ...stores,
        db: { prepare: (sql: string) => stores.db.prepare(sql), batch: () => Promise.reject(new Error('D1 is down')) } as unknown as D1Database,
      })
      expect(await runJob(token)).toMatchObject({ status: 500, body: { ok: false, database: 'failed', photos: { left: 0 } } })
      expect(await problem()).toMatchObject({ status: 'open', kind: 'job', title: 'The database backup failed' })
      custom.backupStores = real
      expect((await runJob(token)).status).toBe(200)
      expect((await problem()).status).toBe('fixed')
    } finally {
      custom.backupStores = real
      await payload.delete({ collection: 'alerts', where })
    }
  })

  it('refuses to load a file the site did not make', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'restore-bad-'))
    writeFileSync(path.join(dir, 'x'), '')
    const run = spawnSync('node', ['scripts/cloudflare/restore.mjs'], {
      encoding: 'utf8',
      env: { ...process.env, CLOUDFLARE_ENV: 'test', BACKUP: 'yesterday', RESTORE_LOCAL_DIR: dir },
    })
    rmSync(dir, { recursive: true, force: true })
    expect(run.status).toBe(1)
    expect(run.stderr).toMatch(/must be a date/)
  })
})
