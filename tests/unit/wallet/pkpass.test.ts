// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { passImages } from '@/lib/wallet/images'
import { buildPkpass } from '@/lib/wallet/pkpass'
import { loadSigner } from '@/lib/wallet/signer'
import { testWalletEnv } from '../../helpers/walletCert'

let files: Record<string, Uint8Array>
let dir: string
const now = new Date('2026-12-21T20:00:00Z')

beforeAll(() => {
  const env = testWalletEnv()
  const signer = loadSigner({ cert: env.APPLE_PASS_CERT, key: env.APPLE_PASS_KEY, wwdr: env.APPLE_WWDR_CERT })
  files = unzipSync(buildPkpass({ description: 'Café ✶ night' }, passImages(), signer, now))
  dir = mkdtempSync(path.join(tmpdir(), 'pkpass-'))
  for (const [name, bytes] of Object.entries(files)) writeFileSync(path.join(dir, name), bytes)
  writeFileSync(path.join(dir, 'ca.pem'), env.APPLE_WWDR_CERT)
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const verify = (content: string) =>
  execFileSync(
    'openssl',
    ['cms', '-verify', '-inform', 'DER', '-in', 'signature', '-content', content, '-CAfile', 'ca.pem', '-purpose', 'any', '-binary', '-out', 'verified'],
    { cwd: dir, stdio: 'pipe' },
  )

describe('buildPkpass', () => {
  it('has the pass, the icon and logo Wallet needs, the manifest and the signature', () => {
    expect(Object.keys(files).sort()).toEqual(
      ['icon.png', 'icon@2x.png', 'icon@3x.png', 'logo.png', 'logo@2x.png', 'logo@3x.png', 'manifest.json', 'pass.json', 'signature'],
    )
    expect(Array.from(files['icon.png'].slice(1, 4), (b) => String.fromCharCode(b)).join('')).toBe('PNG')
    expect(JSON.parse(strFromU8(files['pass.json'])).description).toBe('Café ✶ night')
  })

  it('lists the SHA-1 of every file in the manifest', () => {
    const manifest = JSON.parse(strFromU8(files['manifest.json']))
    const expected = Object.fromEntries(
      Object.entries(files)
        .filter(([name]) => name !== 'manifest.json' && name !== 'signature')
        .map(([name, bytes]) => [name, createHash('sha1').update(bytes).digest('hex')]),
    )
    expect(manifest).toEqual(expected)
  })

  it('is signed so that OpenSSL, an independent reader, accepts it, and only for this manifest', () => {
    expect(() => verify('manifest.json')).not.toThrow()
    expect(() => verify('pass.json')).toThrow()
    const dump = execFileSync('openssl', ['cms', '-cmsout', '-print', '-inform', 'DER', '-in', 'signature'], { cwd: dir, encoding: 'utf8' })
    expect(dump).toMatch(/signingTime[\s\S]*?Dec 21 20:00:00 2026 GMT/)
    // Both certificates travel with it, and the manifest itself does not (detached).
    expect(dump).toContain('Pass Type ID')
    expect(dump).toContain('Cirque test CA')
    expect(dump).toMatch(/eContent: <ABSENT>/)
  })
})
