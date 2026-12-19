'use client'

import jsQR from 'jsqr'
import { useCallback, useEffect, useRef, useState } from 'react'

type Result = { result: 'ok' | 'already' | 'invalid'; message: string }
type EventOption = { id: string; label: string }

const COLORS: Record<Result['result'], string> = { ok: '#1f8a3a', already: '#c47f00', invalid: '#c1121f' }
const TITLES: Record<Result['result'], string> = { ok: 'Let in', already: 'Already scanned', invalid: 'Not valid' }

/**
 * Door scanner for phones. Uses the rear camera and jsQR (iPhone Safari has no built-in
 * barcode reader). Codes can also be typed in by hand.
 */
export function Scanner({ events, defaultEventId }: { events: EventOption[]; defaultEventId?: string }) {
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [eventId, setEventId] = useState(defaultEventId ?? events[0]?.id ?? '')
  const [camera, setCamera] = useState<'off' | 'on' | 'error'>('off')
  const [result, setResult] = useState<Result | null>(null)
  const [manual, setManual] = useState('')
  const busy = useRef(false)
  const lastCode = useRef<{ code: string; at: number } | null>(null)

  const check = useCallback(
    async (code: string) => {
      if (busy.current) return
      busy.current = true
      try {
        const res = await fetch('/api/door/check-in', {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ code, eventId: eventId || null }),
        })
        const data = (await res.json()) as Result & { error?: string }
        setResult(res.ok ? data : { result: 'invalid', message: data.error ?? 'Could not check ticket.' })
        if ('vibrate' in navigator) navigator.vibrate(data.result === 'ok' ? 80 : [80, 60, 80])
      } catch {
        setResult({ result: 'invalid', message: 'No connection. Try again.' })
      } finally {
        busy.current = false
      }
    },
    [eventId],
  )

  useEffect(() => {
    if (camera !== 'on') return
    let stream: MediaStream | null = null
    let frame = 0
    let stopped = false
    let lastScan = 0

    const tick = (t: number) => {
      if (stopped) return
      frame = requestAnimationFrame(tick)
      // About 8 decodes a second on a small copy of the frame: plenty for QR codes and easy on
      // an iPhone's battery over a whole night.
      if (t - lastScan < 125) return
      lastScan = t
      const v = video.current
      const c = canvas.current
      if (!v || !c || v.readyState !== v.HAVE_ENOUGH_DATA || !v.videoWidth) return
      const scale = Math.min(1, 640 / v.videoWidth)
      c.width = Math.round(v.videoWidth * scale)
      c.height = Math.round(v.videoHeight * scale)
      const ctx = c.getContext('2d', { willReadFrequently: true })
      if (!ctx) return
      ctx.drawImage(v, 0, 0, c.width, c.height)
      const img = ctx.getImageData(0, 0, c.width, c.height)
      const qr = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })
      const now = Date.now()
      if (!qr?.data) return
      // The same code stays "seen" while it's in front of the camera and for 10 seconds after,
      // so holding a ticket up doesn't flip green to "already scanned".
      if (lastCode.current?.code === qr.data && now - lastCode.current.at < 10_000) {
        lastCode.current.at = now
        return
      }
      lastCode.current = { code: qr.data, at: now }
      void check(qr.data)
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((s) => {
        stream = s
        if (video.current) {
          video.current.srcObject = s
          void video.current.play()
        }
        frame = requestAnimationFrame(tick)
      })
      .catch(() => setCamera('error'))

    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [camera, check])

  return (
    <div style={{ maxWidth: 520, margin: '0 auto', display: 'grid', gap: 16 }}>
      <label style={{ display: 'grid', gap: 4 }}>
        <span>Event</span>
        <select value={eventId} onChange={(e) => setEventId(e.target.value)} style={{ padding: 10, fontSize: 16 }}>
          <option value="">Any event</option>
          {events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.label}
            </option>
          ))}
        </select>
      </label>

      {result && (
        <div
          role="status"
          aria-live="assertive"
          data-testid="scan-result"
          data-result={result.result}
          style={{ background: COLORS[result.result], color: 'white', padding: 20, borderRadius: 12, textAlign: 'center' }}
        >
          <div style={{ fontSize: 32, fontWeight: 700 }}>{TITLES[result.result]}</div>
          <div style={{ fontSize: 18 }}>{result.message}</div>
        </div>
      )}

      {camera === 'on' ? (
        <>
          <video ref={video} playsInline muted style={{ width: '100%', borderRadius: 12, background: '#000' }} />
          <canvas ref={canvas} style={{ display: 'none' }} />
          <button type="button" className="tracked rounded-sm border-2 border-circus px-4 py-2 font-bold text-circus" onClick={() => setCamera('off')}>
            Stop camera
          </button>
        </>
      ) : (
        <button type="button" className="tracked rounded-sm bg-circus px-6 py-3 font-bold text-cream" onClick={() => setCamera('on')} style={{ padding: 16, fontSize: 18 }}>
          Start camera
        </button>
      )}
      {camera === 'error' && (
        <p role="alert">Couldn&apos;t open the camera. Allow camera access for this site in Settings, or type codes below.</p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (manual.trim()) void check(manual.trim())
          setManual('')
        }}
        style={{ display: 'flex', gap: 8 }}
      >
        <label style={{ flex: 1 }}>
          <span className="sr-only" style={{ position: 'absolute', left: -9999 }}>
            Ticket code
          </span>
          <input
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            placeholder="Type a ticket code"
            autoCapitalize="characters"
            autoComplete="off"
            aria-label="Ticket code"
            style={{ width: '100%', padding: 10, fontSize: 16 }}
          />
        </label>
        <button type="submit" className="tracked rounded-sm border-2 border-circus px-4 py-2 font-bold text-circus" style={{ margin: 0 }}>
          Check
        </button>
      </form>
      <p style={{ fontSize: 13, opacity: 0.8 }}>
        Lost their email? Find them under Ticketing → Tickets by name, then type their code here.
      </p>
    </div>
  )
}
