// @vitest-environment node
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { loadSigner, walletFromEnv } from '@/lib/wallet/signer'
import { WWDR_G4 } from '@/lib/wallet/wwdr'
import forge from 'node-forge'
import { TEST_PASS_TYPE_ID, TEST_TEAM_ID, testWalletEnv } from '../../helpers/walletCert'

let env: ReturnType<typeof testWalletEnv>
beforeAll(() => {
  env = testWalletEnv()
})
afterEach(() => vi.restoreAllMocks())

const input = (e: typeof env) => ({ cert: e.APPLE_PASS_CERT, key: e.APPLE_PASS_KEY, wwdr: e.APPLE_WWDR_CERT })

describe('loadSigner', () => {
  it('reads the pass type and team from the certificate, as base64 or PEM', () => {
    const signer = loadSigner(input(env))
    expect(signer.passTypeId).toBe(TEST_PASS_TYPE_ID)
    expect(signer.teamId).toBe(TEST_TEAM_ID)
    const pem = forge.pki.certificateToPem(signer.cert)
    expect(loadSigner({ ...input(env), cert: pem }).passTypeId).toBe(TEST_PASS_TYPE_ID)
  })

  it('says what is wrong with a certificate that would not work', () => {
    const other = testWalletEnv()
    expect(() => loadSigner({ ...input(env), key: other.APPLE_PASS_KEY })).toThrow(/does not belong/)
    expect(() => loadSigner({ ...input(env), wwdr: other.APPLE_WWDR_CERT })).toThrow(/not issued by/)
    expect(() => loadSigner(input(testWalletEnv({ passTypeId: 'com.not.a.pass' })))).toThrow(/not a Pass Type ID/)
    expect(() => loadSigner(input(testWalletEnv({ notAfter: new Date('2026-01-01') })))).toThrow(/expired on 2026-01-01/)
  })
})

describe('walletFromEnv', () => {
  it('is off without both secrets', () => {
    expect(walletFromEnv({})).toBeNull()
    expect(walletFromEnv({ APPLE_PASS_CERT: env.APPLE_PASS_CERT })).toBeNull()
  })

  it('is on with them, and turns off when the certificate runs out', () => {
    expect(walletFromEnv(env)?.passTypeId).toBe(TEST_PASS_TYPE_ID)
    expect(walletFromEnv(env, new Date(Date.now() + 400 * 86_400_000))).toBeNull()
  })

  it('stays off, logging why once and never the key, when the settings are wrong', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const bad = { ...env, APPLE_PASS_KEY: 'hunter2' }
    expect(walletFromEnv(bad)).toBeNull()
    expect(walletFromEnv(bad)).toBeNull()
    expect(log).toHaveBeenCalledTimes(1)
    expect(String(log.mock.calls[0])).toContain('Apple Wallet is off')
    expect(String(log.mock.calls[0])).not.toContain('hunter2')
  })
})

describe("Apple's intermediate certificate", () => {
  it('is the WWDR G4 one, the issuer of Pass Type ID certificates, and has not run out', () => {
    const cert = forge.pki.certificateFromPem(WWDR_G4)
    expect(cert.subject.getField('OU').value).toBe('G4')
    expect(cert.subject.getField('CN').value).toBe('Apple Worldwide Developer Relations Certification Authority')
    // Fails a month ahead, as a reminder to update it.
    expect(cert.validity.notAfter.getTime()).toBeGreaterThan(Date.now() + 30 * 86_400_000)
  })
})
