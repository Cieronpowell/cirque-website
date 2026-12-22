import forge from 'node-forge'

import { WWDR_G4 } from './wwdr'

/** Everything needed to sign passes, read from the certificate Apple issued to the Cirque. */
export type WalletSigner = {
  passTypeId: string
  teamId: string
  cert: forge.pki.Certificate
  key: forge.pki.rsa.PrivateKey
  wwdr: forge.pki.Certificate
}

type Env = Record<string, string | undefined>

const UID = '0.9.2342.19200300.100.1.1'
const ORG_UNIT = '2.5.4.11'

/** Reads a certificate as PEM text or as base64 of the .cer file Apple gives you. */
function readCert(text: string) {
  if (text.includes('-----BEGIN')) return forge.pki.certificateFromPem(text)
  return forge.pki.certificateFromAsn1(forge.asn1.fromDer(forge.util.decode64(text.replace(/\s+/g, ''))))
}

/** Checks the signature too, since two Apple certificates can share a name. */
function issuedBy(issuer: forge.pki.Certificate, cert: forge.pki.Certificate) {
  try {
    return issuer.verify(cert)
  } catch {
    return false
  }
}

/**
 * Checks and loads the signing certificate. Throws with a plain reason when something is wrong,
 * because Wallet itself only ever says that it can't add the pass.
 */
export function loadSigner(input: { cert: string; key: string; wwdr?: string }, now = new Date()): WalletSigner {
  const cert = readCert(input.cert)
  const key = forge.pki.privateKeyFromPem(input.key)
  const wwdr = readCert(input.wwdr || WWDR_G4)

  const passTypeId = cert.subject.attributes.find((a) => a.type === UID)?.value
  const teamId = cert.subject.attributes.find((a) => a.type === ORG_UNIT)?.value
  if (typeof passTypeId !== 'string' || !passTypeId.startsWith('pass.') || typeof teamId !== 'string') {
    throw new Error('APPLE_PASS_CERT is not a Pass Type ID certificate')
  }
  if (!(cert.publicKey as forge.pki.rsa.PublicKey).n.equals(key.n)) {
    throw new Error('APPLE_PASS_KEY does not belong to APPLE_PASS_CERT')
  }
  if (cert.validity.notAfter <= now) {
    throw new Error(`APPLE_PASS_CERT expired on ${cert.validity.notAfter.toISOString().slice(0, 10)}`)
  }
  if (!issuedBy(wwdr, cert)) throw new Error('APPLE_PASS_CERT was not issued by the Apple certificate in use')
  return { passTypeId, teamId, cert, key, wwdr }
}

let cached: { id: string; signer: WalletSigner | null } | null = null

/**
 * The signer from APPLE_PASS_CERT and APPLE_PASS_KEY, or null when Apple Wallet isn't set up (the
 * site then doesn't offer it). A bad or expired certificate also gives null, with the reason logged,
 * so a mistake there never breaks the tickets page or the ticket email.
 */
export function walletFromEnv(env: Env = process.env, now = new Date()): WalletSigner | null {
  const { APPLE_PASS_CERT: cert, APPLE_PASS_KEY: key, APPLE_WWDR_CERT: wwdr } = env
  if (!cert || !key) return null
  const id = [cert, key, wwdr].join('|')
  if (cached?.id !== id) {
    try {
      cached = { id, signer: loadSigner({ cert, key, wwdr }, now) }
    } catch (err) {
      console.error(`Apple Wallet is off: ${(err as Error).message}`)
      cached = { id, signer: null }
    }
  }
  const signer = cached.signer
  // It can run out while the server is up.
  return signer && signer.cert.validity.notAfter > now ? signer : null
}
