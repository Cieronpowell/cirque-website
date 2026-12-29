import type { EmailAdapter } from 'payload'

/**
 * Hands emails to the e2e tests' stand-in server instead of sending them, so a test can open one
 * and follow its links. Only reachable through standInUrl, which is null on any real site.
 */
export const testOutbox =
  (url: string): EmailAdapter<void> =>
  () => ({
    name: 'test-outbox',
    defaultFromAddress: 'tickets@localhost',
    defaultFromName: 'The Cirque',
    async sendEmail({ to, subject, html, text, replyTo }) {
      const res = await fetch(`${url}/emails`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ to, subject, html, text, replyTo }),
      })
      if (!res.ok) throw new Error(`The test outbox answered ${res.status}`)
    },
  })
