import type { CollectionSlug, Field, FieldHook } from 'payload'

export const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

/** Picks the first of base, base-2, base-3 ... that `isTaken` says is free. */
export async function uniqueSlug(base: string, isTaken: (slug: string) => Promise<boolean>) {
  let candidate = base
  for (let n = 2; await isTaken(candidate); n++) candidate = `${base}-${n}`
  return candidate
}

/**
 * A slug that fills itself from another field when left blank, and gets a -2, -3 ... suffix
 * when another document already uses it (e.g. a monthly "The Cirque Club Night").
 */
export const slugField = (from: string, fallback = 'item'): Field => {
  const hook: FieldHook = async ({ value, data, originalDoc, req, collection }) => {
    const typed = typeof value === 'string' ? slugify(value) : ''
    const source = data?.[from] ?? originalDoc?.[from]
    const base = typed || (typeof source === 'string' ? slugify(source) : '') || fallback
    if (!collection || !req?.payload) return base
    const ownId = originalDoc?.id
    return uniqueSlug(base, async (slug) => {
      const res = await req.payload.find({
        collection: collection.slug as CollectionSlug,
        where: { and: [{ slug: { equals: slug } }, ...(ownId ? [{ id: { not_equals: ownId } }] : [])] },
        limit: 1,
        depth: 0,
        draft: true,
        overrideAccess: true,
        req,
      })
      return res.totalDocs > 0
    })
  }

  return {
    name: 'slug',
    type: 'text',
    unique: true,
    index: true,
    admin: { position: 'sidebar', description: 'Used in the URL. Leave blank to generate it.' },
    hooks: { beforeValidate: [hook] },
  }
}
