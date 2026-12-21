'use client'

import jsQR from 'jsqr'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

/** 'unknown' means the ticket couldn't be checked, which is not the same as a bad ticket. */
type Result = { result: 'ok' | 'already' | 'invalid' | 'unknown'; message: string }
type EventOption = { id: string; label: string }

/** Solid, high-contrast colours with a symbol too, so the state reads at a glance in the dark. */
const STYLES: Record<Result['result'], { box: string; symbol: string; title: string }> = {
  ok: { box: 'bg-green-600 text-white', symbol: '✓', title: 'Let in' },
  already: { box: 'bg-amber-400 text-black', symbol: '!', title: 'Already scanned' },
  invalid: { box: 'bg-red-600 text-white', symbol: '✕', title: 'Not valid' },
  unknown: { box: 'bg-white text-black', symbol: '?', title: "Couldn't check" },
}

function onVisibilityChange(callback: () => void) {
  document.addEventListener('visibilitychange', callback)
  return () => document.removeEventListener('visibilitychange', callback)
}

/**
 * Door scanner for phones. Uses the rear camera and jsQR (iPhone Safari has no built-in
 * barcode reader). Codes can also be typed in by hand.
 */
export function Scanner({ events, defaultEventId }: { events: EventOption[]; defaultEventId?: string }) {
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [eventId, setEventId] = useState(defaultEventId ?? events[0]?.id ?? '')
  const [camera, setCamera] = useState<'off' | 'on' | 'error'>('off')
  const visible = useSyncExternalStore(
    onVisibilityChange,
    () => document.visibilityState === 'visible',
    () => true,
  )
  const [result, setResult] = useState<Result | null>(null)
  const [manual, setManual] = useState('')
  const busy = useRef(false)
  const lastCode = useRef<{ code: string; at: number } | null>(null)

  const check = useCallback(
    async (code: string) => {
      if (busy.current) return
      busy.current = true
      const couldNotCheck = (message: string) => {
        setResult({ result: 'unknown', message })
        // Let the same ticket be scanned again straight away.
        lastCode.current = null
      }
      try {
        const res = await fetch('/api/door/check-in', {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ code, eventId }),
        })
        if (res.status === 401) return couldNotCheck('You have been logged out. Refresh this page and log in again.')
        if (!res.ok) return couldNotCheck('Something went wrong. Scan the ticket again.')
        const data = (await res.json()) as Result
        setResult(data)
        if ('vibrate' in navigator) navigator.vibrate(data.result === 'ok' ? 80 : [80, 60, 80])
      } catch {
        couldNotCheck('No connection. Scan the ticket again.')
      } finally {
        busy.current = false
      }
    },
    [eventId],
  )

  useEffect(() => {
    // Let go of the camera in the background and open it again on return. An iPhone home screen
    // app otherwise comes back to a frozen picture.
    if (camera !== 'on' || !visible) return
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
        // Stopped while the camera was still opening: don't leave it running.
        if (stopped) {
          s.getTracks().forEach((t) => t.stop())
          return
        }
        stream = s
        if (video.current) {
          video.current.srcObject = s
          void video.current.play()
        }
        frame = requestAnimationFrame(tick)
      })
      .catch(() => {
        if (!stopped) setCamera('error')
      })

    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [camera, check, visible])

  const style = result ? STYLES[result.result] : null
  const bigButton = 'w-full rounded-xl px-6 py-5 text-xl font-bold'

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <label className="grid min-w-0 gap-1">
        <span className="text-sm font-semibold text-neutral-400">Event</span>
        <select
          value={eventId}
          onChange={(e) => setEventId(e.target.value)}
          className="w-full min-w-0 truncate rounded-xl border border-neutral-600 bg-neutral-900 p-4 text-lg text-white"
        >
          {events.map((e) => (
            <option key={e.id} value={e.id}>
              {e.label}
            </option>
          ))}
        </select>
      </label>

      {/* Always on the page, so screen readers announce each result as it lands. */}
      <div role="status" aria-live="assertive">
        {result && style && (
          <div
            data-testid="scan-result"
            data-result={result.result}
            className={`grid min-h-[40vh] place-content-center gap-2 rounded-2xl p-6 text-center ${style.box}`}
          >
            <div aria-hidden="true" className="text-8xl font-black leading-none">
              {style.symbol}
            </div>
            <div className="text-4xl font-extrabold">{style.title}</div>
            <div className="text-xl font-medium">{result.message}</div>
          </div>
        )}
      </div>

      {camera === 'on' ? (
        <>
          <video ref={video} playsInline muted className="w-full rounded-xl bg-neutral-900" />
          <canvas ref={canvas} className="hidden" />
          <button type="button" className={`${bigButton} border-2 border-white text-white`} onClick={() => setCamera('off')}>
            Stop camera
          </button>
        </>
      ) : (
        <button type="button" className={`${bigButton} bg-white text-black`} onClick={() => setCamera('on')}>
          Start camera
        </button>
      )}
      {camera === 'error' && (
        <p role="alert" className="rounded-xl bg-red-600 p-4 text-lg font-semibold text-white">
          Couldn&apos;t open the camera. Allow camera access for this site in Settings, or type codes below.
        </p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (manual.trim()) void check(manual.trim())
          setManual('')
        }}
        className="flex gap-2"
      >
        <input
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          placeholder="Type a ticket code"
          autoCapitalize="characters"
          autoComplete="off"
          aria-label="Ticket code"
          className="min-w-0 flex-1 rounded-xl border border-neutral-600 bg-neutral-900 p-4 text-lg text-white placeholder:text-neutral-500"
        />
        <button type="submit" className="rounded-xl bg-white px-6 text-lg font-bold text-black">
          Check
        </button>
      </form>
      <p className="text-sm text-neutral-400">
        Lost their email? Find them in the admin under Tickets &amp; sales → Tickets by name, then type their code here.
      </p>
    </div>
  )
}
