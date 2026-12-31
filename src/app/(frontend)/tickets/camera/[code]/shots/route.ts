import { saveShot } from '@/lib/camera/service'
import { MAX_SHOT_BYTES } from '@/lib/camera/rules'
import { getClient } from '@/lib/data'

/** Takes one photo from a fan's camera page. The page sends it again if this doesn't answer. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  // Only our own page can send this type: a form on another site can't.
  if (req.headers.get('content-type') !== 'image/jpeg') return Response.json({ error: 'Send a JPEG.' }, { status: 415 })
  try {
    const data = await readUpTo(req, MAX_SHOT_BYTES)
    if (!data) return Response.json({ error: 'That photo is too big.' }, { status: 413 })
    const res = await saveShot(await getClient(), (await params).code, req.headers.get('x-shot'), data)
    return res.ok ? Response.json({ taken: res.taken }) : Response.json({ error: res.error }, { status: res.status })
  } catch (err) {
    console.error('Saving a guest photo failed', err)
    return Response.json({ error: 'Something went wrong.' }, { status: 500 })
  }
}

/** The body, or null as soon as it's bigger than `max`. Its stated length can be missing, so count what arrives. */
async function readUpTo(req: Request, max: number): Promise<Uint8Array | null> {
  if (Number(req.headers.get('content-length')) > max) return null
  const parts: Uint8Array[] = []
  let size = 0
  const reader = req.body?.getReader()
  for (let next = await reader?.read(); next && !next.done; next = await reader!.read()) {
    size += next.value.length
    if (size > max) {
      await reader!.cancel()
      return null
    }
    parts.push(next.value)
  }
  return new Uint8Array(Buffer.concat(parts))
}
