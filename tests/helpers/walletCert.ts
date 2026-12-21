import forge from 'node-forge'

export const TEST_PASS_TYPE_ID = 'pass.test.cirque.ticket'
export const TEST_TEAM_ID = 'TESTTEAM01'

type Name = { shortName?: string; type?: string; value: string }

function certificate(input: { subject: Name[]; issuer: Name[]; publicKey: forge.pki.PublicKey; signWith: forge.pki.PrivateKey; notAfter: Date; ca?: boolean }) {
  const cert = forge.pki.createCertificate()
  cert.publicKey = input.publicKey
  cert.serialNumber = `01${forge.util.bytesToHex(forge.random.getBytesSync(8))}`
  cert.validity.notBefore = new Date(Date.now() - 86_400_000)
  cert.validity.notAfter = input.notAfter
  cert.setSubject(input.subject as forge.pki.CertificateField[])
  cert.setIssuer(input.issuer as forge.pki.CertificateField[])
  if (input.ca) cert.setExtensions([{ name: 'basicConstraints', cA: true }])
  cert.sign(input.signWith as forge.pki.rsa.PrivateKey, forge.md.sha256.create())
  return cert
}

/**
 * A throwaway stand-in for Apple: its own issuing certificate and a pass certificate shaped like
 * Apple's, as the environment variables the site reads. Never accepted by a real iPhone.
 */
export function testWalletEnv(over: { notAfter?: Date; passTypeId?: string } = {}) {
  const inAYear = new Date(Date.now() + 365 * 86_400_000)
  const caKeys = forge.pki.rsa.generateKeyPair(2048)
  const keys = forge.pki.rsa.generateKeyPair(2048)
  const issuer: Name[] = [{ shortName: 'CN', value: 'Cirque test CA' }]
  const ca = certificate({ subject: issuer, issuer, publicKey: caKeys.publicKey, signWith: caKeys.privateKey, notAfter: inAYear, ca: true })
  const pass = certificate({
    subject: [
      { type: '0.9.2342.19200300.100.1.1', value: over.passTypeId ?? TEST_PASS_TYPE_ID },
      { shortName: 'CN', value: `Pass Type ID: ${TEST_PASS_TYPE_ID}` },
      { shortName: 'OU', value: TEST_TEAM_ID },
    ],
    issuer,
    publicKey: keys.publicKey,
    signWith: caKeys.privateKey,
    notAfter: over.notAfter ?? inAYear,
  })
  return {
    // The way Cirque pastes it: the .cer file as base64.
    APPLE_PASS_CERT: forge.util.encode64(forge.asn1.toDer(forge.pki.certificateToAsn1(pass)).getBytes()),
    APPLE_PASS_KEY: forge.pki.privateKeyToPem(keys.privateKey),
    APPLE_WWDR_CERT: forge.pki.certificateToPem(ca),
  }
}
