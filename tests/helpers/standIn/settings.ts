/** Made-up settings shared by the stand-in server, the site under test and the tests. None are real keys. */
export const SITE_PORT = 3100
export const STAND_IN_PORT = 4010
export const SITE = `http://localhost:${SITE_PORT}`
export const STAND_IN = `http://localhost:${STAND_IN_PORT}`

export const siteEnv = {
  SITE_URL: SITE,
  SQUARE_ENVIRONMENT: 'sandbox',
  ALLOW_FAKE_PAYMENTS: '1',
  STAND_IN_URL: STAND_IN,
  SQUARE_ACCESS_TOKEN: 'stand-in-access-token',
  SQUARE_LOCATION_ID: 'STANDINLOCATION',
  SQUARE_APPLICATION_ID: 'sandbox-stand-in-app',
  SQUARE_WEBHOOK_SIGNATURE_KEY: 'stand-in-signature-key',
}
