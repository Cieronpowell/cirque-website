// @vitest-environment node
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { getTeamMembers } from '@/lib/data'
import config from '@/payload.config'

let payload: Payload
const tag = `int-team-${Date.now()}`

describe('Team members collection', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    await payload.delete({ collection: 'team-members', where: { name: { contains: tag } } })
  })

  const add = (name: string) => payload.create({ collection: 'team-members', data: { name: `${name} ${tag}` } })
  const shown = async () => (await getTeamMembers()).filter((m) => m.name.includes(tag)).map((m) => m.name.split(' ')[0])

  it('lists people in the order they were added, then in the order they are moved to', async () => {
    const zoe = await add('Zoe')
    const ada = await add('Ada')
    expect(await shown()).toEqual(['Zoe', 'Ada'])

    await payload.update({ collection: 'team-members', id: zoe.id, data: { _order: `${ada._order}V` } })
    expect(await shown()).toEqual(['Ada', 'Zoe'])
  })

  it('rejects an Instagram link that is not a web address', async () => {
    await expect(
      payload.create({ collection: 'team-members', data: { name: `Bad ${tag}`, instagram: 'javascript:alert(1)' } }),
    ).rejects.toThrow(/instagram/i)
  })

  it('is readable by the public but only editable by admins', async () => {
    const m = await add('Public')
    const found = await payload.find({ collection: 'team-members', where: { id: { equals: m.id } }, overrideAccess: false })
    expect(found.totalDocs).toBe(1)
    await expect(
      payload.create({ collection: 'team-members', data: { name: `Hacked ${tag}` }, overrideAccess: false }),
    ).rejects.toThrow()
    await expect(
      payload.update({ collection: 'team-members', id: m.id, data: { name: 'Hacked' }, overrideAccess: false }),
    ).rejects.toThrow()
    await expect(payload.delete({ collection: 'team-members', id: m.id, overrideAccess: false })).rejects.toThrow()
  })
})
