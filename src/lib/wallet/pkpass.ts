import { strToU8, zipSync } from 'fflate'
import forge from 'node-forge'

import type { WalletSigner } from './signer'

const binary = (bytes: Uint8Array) => forge.util.binary.raw.encode(bytes)

/** Apple's manifest: the SHA-1 of every file in the pass. */
export function manifestOf(files: Record<string, Uint8Array>) {
  const out: Record<string, string> = {}
  for (const [name, bytes] of Object.entries(files)) {
    out[name] = forge.md.sha1.create().update(binary(bytes)).digest().toHex()
  }
  return out
}

/** Detached PKCS #7 signature of the manifest, with the Cirque's certificate and Apple's intermediate. */
export function signManifest(manifest: Uint8Array, signer: WalletSigner, now = new Date()): Uint8Array {
  const p7 = forge.pkcs7.createSignedData()
  p7.content = forge.util.createBuffer(binary(manifest))
  p7.addCertificate(signer.wwdr)
  p7.addCertificate(signer.cert)
  p7.addSigner({
    key: signer.key,
    certificate: signer.cert,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      // The types say string, but forge only writes a correct time from a Date.
      { type: forge.pki.oids.signingTime, value: now as unknown as string },
    ],
  })
  p7.sign({ detached: true })
  return forge.util.binary.raw.decode(forge.asn1.toDer(p7.toAsn1()).getBytes())
}

/** Builds the .pkpass file: the pass, its images, the manifest and the signature, zipped. */
export function buildPkpass(
  pass: object,
  images: Record<string, Uint8Array>,
  signer: WalletSigner,
  now = new Date(),
): Uint8Array {
  const files = { 'pass.json': strToU8(JSON.stringify(pass)), ...images }
  const manifest = strToU8(JSON.stringify(manifestOf(files)))
  return zipSync({ ...files, 'manifest.json': manifest, signature: signManifest(manifest, signer, now) })
}
