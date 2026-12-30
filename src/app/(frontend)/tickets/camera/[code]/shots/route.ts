import { saveShot } from '@/lib/camera/service'
import { MAX_SHOT_BYTES } from '@/lib/camera/rules'
import { getClient } from '@/lib/data'

/** Takes one photo from a fan's camera page. The page sends it again if this doesn't answer. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  // Only our own page can send this type: a form on another site can't.
  if (req.headers.get('content-type') !== 'image/jpeg') return Response.json({ error: 'Send a JPEG.' }, { status: 415 })
  if (Number(req.headers.get('content-length')) > MAX_SHOT_BYTES) return Response.json({ error: 'That photo is too big.' }, { status: 413 })
  try {
    const data = new Uint8Array(await req.arrayBuffer())
    const res = await saveShot(await getClient(), (await params).code, req.headers.get('x-shot'), data)
    return res.ok ? Response.json({ taken: res.taken }) : Response.json({ error: res.error }, { status: res.status })
  } catch (err) {
    console.error('Saving a guest photo failed', err)
    return Response.json({ error: 'Something went wrong.' }, { status: 500 })
  }
}
