'use client'

import jsQR from 'jsqr'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { TicketLookup } from './TicketLookup'

/** 'unknown' means the ticket couldn't be checked, which is not the same as a bad ticket. */
type Result = { result: 'ok' | 'already' | 'invalid' | 'unknown'; message: string; title?: string; arrived?: number; reward?: string }
type EventOption = { id: string; label: string }

/** Solid, high-contrast colours with a symbol too, so the state reads at a glance in the dark. */
const STYLES: Record<Result['result'], { box: string; symbol: string; title: string }> = {
  ok: { box: 'bg-green-600 text-white', symbol: '✓', title: 'Let in' },
  already: { box: 'bg-amber-400 text-black', symbol: '!', title: 'Already scanned' },
  invalid: { box: 'bg-red-600 text-white', symbol: '✕', title: 'Not valid' },
  unknown: { box: 'bg-white text-black', symbol: '?', title: "Couldn't check" },
}

/** "Let in" clears itself after this long, so the line keeps moving. Anything else, or a reward to hand over, waits for a tap. */
const NEXT_AFTER_MS = 3000
/** A ticket still in front of the camera, or gone for less than this, isn't scanned again. */
const SAME_TICKET_MS = 3000

function onVisibilityChange(callback: () => void) {
  document.addEventListener('visibilitychange', callback)
  return () => document.removeEventListener('visibilitychange', callback)
}

/**
 * Door scanner for phones. Uses the rear camera and jsQR (iPhone Safari has no built-in
 * barcode reader). Codes can also be typed in by hand.
 */
export function Scanner({
  events,
  defaultEventId,
  lookup = false,
  guestList = false,
}: {
  events: EventOption[]
  defaultEventId?: string
  /** Search tickets by name or email (the `doorLookup` feature). */
  lookup?: boolean
  /** Search the guest list by name (the `guestList` feature). */
  guestList?: boolean
}) {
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
  // True while a ticket is being checked and until its result is cleared, so nothing else is scanned.
  const busy = useRef(false)
  const nextButton = useRef<HTMLButtonElement>(null)
  const focusedBefore = useRef<Element | null>(null)
  const lastCode = useRef<{ code: string; at: number } | null>(null)

  const check = useCallback(
    async (
      who: { code: string } | { ticketId: string } | { guestId: string; count: number },
    ): Promise<Result | undefined> => {
      if (busy.current) return
      busy.current = true
      const couldNotCheck = (message: string) => {
        const unknown: Result = { result: 'unknown', message }
        setResult(unknown)
        // Let the same ticket be scanned again straight away.
        lastCode.current = null
        return unknown
      }
      try {
        const res = await fetch('guestId' in who ? '/api/door/guest-check-in' : '/api/door/check-in', {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...who, eventId }),
        })
        if (res.status === 401) return couldNotCheck('You have been logged out. Refresh this page and log in again.')
        // The feature was switched off while its results were on screen.
        if (res.status === 404)
          return couldNotCheck(
            'guestId' in who ? 'The guest list was switched off.' : 'Finding tickets by name was switched off. Scan their QR code.',
          )
        if (!res.ok) return couldNotCheck('Something went wrong. Try again.')
        const data = (await res.json()) as Result
        setResult(data)
        if ('vibrate' in navigator) navigator.vibrate(data.result === 'ok' ? 80 : [80, 60, 80])
        return data
      } catch {
        return couldNotCheck('No connection. Try again.')
      }
    },
    [eventId],
  )

  /** Clears the result and goes back to scanning. */
  const next = useCallback(() => {
    setResult(null)
    busy.current = false
    // The ticket just scanned is often still in view. Without this it would come up "already scanned".
    if (lastCode.current) lastCode.current.at = Date.now()
    // Back to where a keyboard user was, but not into a text box: that opens the phone's keyboard.
    if (focusedBefore.current instanceof HTMLButtonElement) focusedBefore.current.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    if (!result) return
    focusedBefore.current = document.activeElement
    nextButton.current?.focus()
    if (result.result !== 'ok' || result.reward) return
    const timer = setTimeout(next, NEXT_AFTER_MS)
    return () => clearTimeout(timer)
  }, [result, next])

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
      if (t - lastScan < 125 || busy.current) return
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
      // The same code stays "seen" while it's in front of the camera and for a moment after, so
      // holding a ticket up doesn't flip green to "already scanned".
      if (lastCode.current?.code === qr.data && now - lastCode.current.at < SAME_TICKET_MS) {
        lastCode.current.at = now
        return
      }
      lastCode.current = { code: qr.data, at: now }
      void check({ code: qr.data })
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

      {/* Covers the whole screen until the next ticket. Always on the page, so screen readers announce each result as it lands. */}
      <div role="status" aria-live="assertive">
        {result && style && (
          <div
            data-testid="scan-result"
            data-result={result.result}
            className={`fixed inset-0 z-50 flex flex-col gap-6 overflow-y-auto p-6 pb-10 text-center ${style.box}`}
          >
            <div className="my-auto grid grid-cols-[minmax(0,1fr)] gap-2 break-words">
              <div aria-hidden="true" className="text-8xl font-black leading-none">
                {style.symbol}
              </div>
              <div className="text-4xl font-extrabold">{result.title ?? style.title}</div>
              <div className="text-2xl font-medium">{result.message}</div>
              {result.reward && (
                <div data-testid="scan-reward" className="mt-4 rounded-xl bg-white p-5 text-2xl font-bold text-black">
                  {result.reward}
                </div>
              )}
            </div>
            <button ref={nextButton} type="button" className={`${bigButton} bg-black text-white`} onClick={next}>
              {camera === 'on' ? 'Scan next ticket' : 'Next'}
            </button>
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

      {(lookup || guestList) && (
        <TicketLookup
          key={eventId}
          eventId={eventId}
          lookup={lookup}
          guestList={guestList}
          onLetIn={(ticketId) => check({ ticketId })}
          onLetInGuest={(guestId, count) => check({ guestId, count })}
        />
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (manual.trim()) void check({ code: manual.trim() })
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
      {!lookup && (
        <p className="text-sm text-neutral-400">
          Lost their email? An admin can search their name under Tickets &amp; sales → Tickets. Then type the code here.
        </p>
      )}
    </div>
  )
}
