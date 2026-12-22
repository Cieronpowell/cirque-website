// @vitest-environment node
import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-d1-sqlite'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { rich } from '@/seed/rich'
import { down, up } from '@/migrations/20261221_233000_brand_name'
import config from '@/payload.config'

let payload: Payload
const tag = `int-brand-${Date.now()}`
const OLD = 'Cirque is a Whistler music and events crew. We throw club nights.'

describe('Brand name migration', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    await payload.delete({ collection: 'pages', where: { slug: { contains: tag } } })
  })

  const add = (slug: string, title: string, text: string) =>
    payload.create({ collection: 'pages', data: { slug: `${tag}-${slug}`, title, content: rich(text), _status: 'published' } })
  const read = async (id: number) => {
    const page = await payload.findByID({ collection: 'pages', id })
    return [page.title, JSON.stringify(page.content)]
  }

  it('renames the seeded About page and its versions, and nothing the team wrote', async () => {
    const seeded = await add('seeded', 'About Cirque', OLD)
    const own = await add('own', 'Our story', 'We started Cirque in a basement.')
    const ownBefore = await read(own.id)
    const args = { db: (payload.db as unknown as { drizzle: unknown }).drizzle, payload } as unknown as MigrateUpArgs & MigrateDownArgs

    await up(args)
    const [title, content] = await read(seeded.id)
    expect(title).toBe('About the Cirque')
    expect(content).toContain(`"The ${OLD}"`)
    const { docs } = await payload.findVersions({ collection: 'pages', where: { parent: { equals: seeded.id } } })
    expect(docs[0].version.title).toBe('About the Cirque')
    expect(JSON.stringify(docs[0].version.content)).toContain(`"The ${OLD}"`)
    expect(await read(own.id)).toEqual(ownBefore)

    await up(args) // Running it twice must not give "The The Cirque".
    expect((await read(seeded.id))[1]).toBe(content)

    await down(args)
    expect(await read(seeded.id)).toEqual(['About Cirque', expect.stringContaining(`"${OLD}"`)])
  })
})
