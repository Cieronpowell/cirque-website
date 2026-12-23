// @vitest-environment node
import { getPayload, handleEndpoints, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { setOnList, unsubscribeToken, unsubscribeUrl } from '@/lib/newsletter/unsubscribe'
import { addSubscriber } from '@/lib/subscribe'

let payload: Payload
const tokens: Record<string, string> = {}
const tag = `news-${Date.now()}`

const download = (list: string, token?: string) =>
  handleEndpoints({
    config,
    request: new Request(`http://localhost:3000/api/newsletter/${list}.csv`, { headers: token ? { Authorization: `JWT ${token}` } : {} }),
  })
/** This test's rows of a list, since other tests share the database. */
const rows = async (list: string) => (await (await download(list, tokens.admin)).text()).split('\n').filter((l) => l.includes(tag))
const switchExport = (on: boolean) => payload.updateGlobal({ slug: 'feature-flags', data: { enabled: on ? ['newsletterExport'] : [] } })
const signUp = async (who: string, name?: string) => {
  const email = `${who}-${tag}@example.com`
  await addSubscriber(payload, { email, name })
  return (await payload.find({ collection: 'subscribers', where: { email: { equals: email } } })).docs[0]
}

describe('newsletter export and unsubscribe', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
    for (const role of ['admin', 'door'] as const) {
      const login = { email: `${role}-${tag}@example.com`, password: 'a-long-pass-1' }
      await payload.create({ collection: 'users', data: { ...login, role } })
      tokens[role] = (await payload.login({ collection: 'users', data: login })).token!
    }
    await switchExport(true)
  })
  afterAll(async () => {
    await switchExport(false)
    // In two parts: deleting over 100 at once is more variables than D1 allows in a query.
    await payload.delete({ collection: 'subscribers', where: { and: [{ email: { contains: tag } }, { email: { contains: 'many1' } }] } })
    await payload.delete({ collection: 'subscribers', where: { email: { contains: tag } } })
    await payload.delete({ collection: 'users', where: { email: { contains: tag } } })
  })

  it('is for admins only, and only while the feature is on', async () => {
    for (const list of ['subscribed', 'unsubscribed']) {
      expect((await download(list)).status).toBe(401)
      expect((await download(list, tokens.door)).status).toBe(403)
      const res = await download(list, tokens.admin)
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toMatch(/text\/csv/)
      expect(res.headers.get('content-disposition')).toContain(`cirque-newsletter-${list}.csv`)
      expect(res.headers.get('cache-control')).toContain('no-store')
    }
    await switchExport(false)
    expect((await download('subscribed', tokens.admin)).status).toBe(403)
    await switchExport(true)
  })

  it('gives each person their own link, the Whistler day they joined, and a safe name', async () => {
    const jo = await signUp('jo', '=HYPERLINK("http://bad")')
    // 05:00 UTC is still the evening before in Whistler.
    await payload.update({ collection: 'subscribers', id: jo.id, data: { createdAt: '2027-01-02T05:00:00.000Z' } })
    expect(await rows('subscribed')).toEqual([
      `${jo.email},"'=HYPERLINK(""http://bad"")",2027-01-01,${await unsubscribeUrl(jo)}`,
    ])
  })

  it('writes an address starting with + as it is', async () => {
    await payload.create({ collection: 'subscribers', data: { email: `+plus-${tag}@example.com` } })
    expect((await rows('subscribed')).some((l) => l.startsWith(`+plus-${tag}@example.com,`))).toBe(true)
  })

  it('moves someone who unsubscribes to the other list, and only their own link brings them back', async () => {
    const sam = await signUp('sam')
    const token = await unsubscribeToken(sam)
    const on = async (list: string) => (await rows(list)).some((l) => l.startsWith(sam.email))

    expect(await setOnList(payload, token, false)).toBe(true)
    expect([await on('subscribed'), await on('unsubscribed')]).toEqual([false, true])

    // Anyone could type their email into the signup form, so that only sends them the link.
    const send = vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined as never)
    await addSubscriber(payload, { email: sam.email })
    expect(send.mock.calls.map(([mail]) => [mail.to, String(mail.text).includes(token)])).toEqual([[sam.email, true]])
    send.mockRestore()
    expect([await on('subscribed'), await on('unsubscribed')]).toEqual([false, true])

    expect(await setOnList(payload, token, true)).toBe(true)
    expect([await on('subscribed'), await on('unsubscribed')]).toEqual([true, false])
  })

  it('keeps links working while the export is switched off', async () => {
    const lee = await signUp('lee')
    await switchExport(false)
    expect(await setOnList(payload, await unsubscribeToken(lee), false)).toBe(true)
    await switchExport(true)
  })

  it('exports more people than D1 allows variables in one query', async () => {
    for (let i = 0; i < 110; i++) await payload.create({ collection: 'subscribers', data: { email: `many${i}-${tag}@example.com` } })
    expect((await rows('subscribed')).filter((l) => l.startsWith('many'))).toHaveLength(110)
  })
})
