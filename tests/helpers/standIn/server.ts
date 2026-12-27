import { createServer } from 'node:http'

import { siteEnv, SITE, STAND_IN_PORT } from './settings'
import { createStandInSquare } from './square'

/**
 * Runs the stand-in Square, and an outbox for the site's emails, as a server beside the site under
 * test (playwright.square.config.ts). The /test/ paths are for the tests, not the site.
 */
const square = createStandInSquare({
  accessToken: siteEnv.SQUARE_ACCESS_TOKEN,
  locationId: siteEnv.SQUARE_LOCATION_ID,
  signatureKey: siteEnv.SQUARE_WEBHOOK_SIGNATURE_KEY,
  notificationUrl: `${SITE}/api/square/webhook`,
})
const emails: Array<{ to: string }> = []

createServer(async (req, res) => {
  const url = new URL(req.url!, 'http://localhost')
  let text = ''
  for await (const chunk of req) text += chunk
  const send = (status: number, json: unknown) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(json))
  let body
  try {
    body = text ? JSON.parse(text) : undefined
  } catch {
    return send(400, { errors: [{ code: 'BAD_REQUEST', detail: 'The body is not JSON.' }] })
  }

  if (url.pathname === '/emails' && req.method === 'POST') {
    emails.push(body)
    return send(200, { ok: true })
  }
  if (url.pathname === '/test/ready') return send(200, { ok: true })
  if (url.pathname === '/test/emails') return send(200, emails.filter((e) => e.to === url.searchParams.get('to')))
  if (url.pathname === '/test/history') return send(200, square.history(url.searchParams.get('order') ?? ''))
  if (url.pathname === '/test/release') return send(square.release(url.searchParams.get('order') ?? '') ? 200 : 404, {})
  // Someone at the Cirque refunding a payment in Square's own dashboard.
  if (url.pathname === '/test/dashboard-refund') {
    const answer = square.refundPayment(body)
    return send(answer.status, answer.body)
  }
  try {
    const answer = square.handle({ method: req.method!, path: url.pathname, authorization: req.headers.authorization, body })
    send(answer.status, answer.body)
  } catch (err) {
    // Fail this one request, not every test after it.
    console.error(err)
    send(500, { errors: [{ code: 'INTERNAL_SERVER_ERROR', detail: String(err) }] })
  }
}).listen(STAND_IN_PORT, () => console.log(`Stand-in Square on port ${STAND_IN_PORT}`))
