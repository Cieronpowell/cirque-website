'use client'

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from 'react'

import { Starburst } from '@/components/Starburst'
import { takeShot } from '@/lib/camera/film'
import { SHOTS_PER_ROLL } from '@/lib/camera/rules'

type Props = {
  /** Where photos are sent. */
  sendTo: string
  /** Shots already used, on any phone. */
  taken: number
  /** The date printed on the photos. */
  stamp: string
  /** "Tuesday at noon" */
  readyWhen: string
}

type Waiting = { key: string; photo: Blob }

/** How far to drag the wheel, in pixels, to wind to the next shot. */
const WIND = 150
const RETRY_MS = 4000

const buzz = (pattern: number | number[]) => 'vibrate' in navigator && navigator.vibrate(pattern)

/**
 * A disposable camera: a small viewfinder, a shutter, and a wheel to wind before every shot. It never
 * shows the photo. Photos are sent in the background and tried again when the signal is bad.
 */
export function NightCamera({ sendTo, taken, stamp, readyWhen }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const [mode, setMode] = useState<'closed' | 'opening' | 'live' | 'phone'>('closed')
  const [used, setUsed] = useState(taken)
  const [wound, setWound] = useState(0)
  const [flash, setFlash] = useState(false)
  const [hasFlash, setHasFlash] = useState(false)
  const [blink, setBlink] = useState(0)
  const [note, setNote] = useState('')
  const [waiting, setWaiting] = useState<Waiting[]>([])
  const track = useRef<MediaStreamTrack | null>(null)
  const busy = useRef(false)

  const left = Math.max(0, SHOTS_PER_ROLL - used)
  const ready = wound >= 1 && left > 0

  const stop = useCallback(() => {
    track.current?.stop()
    track.current = null
  }, [])
  const opening = useRef(false)
  const open = useCallback(async () => {
    if (opening.current) return
    opening.current = true
    setMode('opening')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1440 } },
        audio: false,
      })
      stop()
      track.current = stream.getVideoTracks()[0]
      setHasFlash(Boolean((track.current.getCapabilities?.() as { torch?: boolean } | undefined)?.torch))
      setMode('live')
      if (video.current) {
        video.current.srcObject = stream
        await video.current.play().catch(() => undefined)
      }
    } catch {
      // Refused, or a browser inside another app that has no camera: use the phone's own instead.
      setMode('phone')
    }
    opening.current = false
  }, [stop])

  useEffect(() => stop, [stop])
  // A phone freezes the picture while the page is in the background, so open the camera again after.
  useEffect(() => {
    if (mode !== 'live') return
    const onChange = () => (document.visibilityState === 'visible' ? void open() : stop())
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [mode, open, stop])

  // Sends photos one at a time, oldest first.
  const sending = useRef(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const [first] = waiting
    if (!first || sending.current) return
    let timer: ReturnType<typeof setTimeout> | undefined
    sending.current = true
    const again = () => {
      sending.current = false
      timer = setTimeout(() => setAttempt((n) => n + 1), RETRY_MS)
    }
    fetch(sendTo, { method: 'POST', headers: { 'content-type': 'image/jpeg', 'x-shot': first.key }, body: first.photo })
      .then(async (res) => {
        // The site is struggling: keep the photo and try again.
        if (res.status >= 500 || res.status === 429) return again()
        const body = (await res.json().catch(() => ({}))) as { taken?: number; error?: string }
        if (!res.ok) setNote(body.error ?? 'That photo was lost.')
        // A friend may be using the same ticket on another phone.
        if (body.taken) setUsed((n) => Math.max(n, body.taken!))
        if (res.status === 409) setUsed(SHOTS_PER_ROLL)
        sending.current = false
        setWaiting((all) => all.filter((w) => w.key !== first.key))
      })
      .catch(again)
    return () => clearTimeout(timer)
  }, [waiting, attempt, sendTo])
  useEffect(() => {
    if (!waiting.length) return
    const online = () => setAttempt((n) => n + 1)
    const leaving = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('online', online)
    addEventListener('beforeunload', leaving)
    return () => {
      removeEventListener('online', online)
      removeEventListener('beforeunload', leaving)
    }
  }, [waiting.length])

  const keep = async (source: CanvasImageSource, width: number, height: number) => {
    const photo = await takeShot(source, width, height, stamp, crypto.getRandomValues(new Uint32Array(1))[0])
    if (!photo) return setNote("That one didn't come out. Try again.")
    setUsed((n) => n + 1)
    setWound(0)
    setWaiting((all) => [...all, { key: crypto.randomUUID(), photo }])
  }

  const torch = (on: boolean) => track.current?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).catch(() => undefined)

  const press = async () => {
    const v = video.current
    if (!ready || busy.current || !v?.videoWidth) return
    busy.current = true
    setNote('')
    try {
      if (flash && hasFlash) {
        await torch(true)
        // Long enough for the camera to adjust to the light.
        await new Promise((done) => setTimeout(done, 350))
      }
      buzz(35)
      setBlink((n) => n + 1)
      await keep(v, v.videoWidth, v.videoHeight)
    } finally {
      if (flash && hasFlash) void torch(false)
      busy.current = false
    }
  }

  const fromPhone = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const file = input.files?.[0]
    if (!file || busy.current) return
    busy.current = true
    setNote('')
    try {
      const picture = await createImageBitmap(file)
      await keep(picture, picture.width, picture.height)
      picture.close()
    } catch {
      setNote("That one didn't come out. Try again.")
    } finally {
      input.value = ''
      busy.current = false
    }
  }

  // Dragging the wheel winds it. A tap or a key press winds it all the way.
  const drag = useRef<{ from: number; at: number; moved: boolean } | null>(null)
  const windTo = (amount: number) => {
    const next = Math.min(1, amount)
    // A click every tenth of a turn, like the ratchet.
    if (Math.floor(next * 10) > Math.floor(wound * 10)) buzz(next >= 1 ? [12, 30, 25] : 8)
    setWound(next)
  }
  const onDrag = (e: PointerEvent) => {
    if (!drag.current) return
    const by = Math.abs(e.clientX - drag.current.from)
    if (by > 6) drag.current.moved = true
    if (drag.current.moved) windTo(Math.max(wound, drag.current.at + by / WIND))
  }
  const justDragged = useRef(false)

  if (mode === 'closed') {
    return (
      <div className="stub bg-cream px-7 py-7 text-stub-ink">
        <h2 className="font-display text-3xl text-circus">{left ? `${left} shots left` : 'Your roll is full'}</h2>
        {left ? (
          <>
            <p className="mt-3">
              Point, shoot, wind on. You can&apos;t see your photos yet: they develop <strong>{readyWhen}</strong>.
            </p>
            <p className="mt-3">
              We pick a few for the event page. Ask before you photograph someone up close, and never anyone who&apos;d mind.
            </p>
            <button type="button" onClick={open} className="tracked mt-6 w-full rounded-sm bg-circus px-5 py-4 text-sm font-bold text-cream hover:bg-flare">
              Open the camera
            </button>
          </>
        ) : (
          <p className="mt-3">
            Your photos develop <strong>{readyWhen}</strong>. Come back to this page to see them.
          </p>
        )}
      </div>
    )
  }

  return (
    <div>
      <div className="relative overflow-hidden rounded-[26px] bg-[linear-gradient(160deg,#b02226,#8a171b_55%,#6e1418)] p-4 pb-5 shadow-[0_24px_50px_rgb(0_0_0/0.6),inset_0_2px_0_rgb(255_255_255/0.18)]">
        <Starburst className="pointer-events-none absolute -bottom-16 -left-16 h-64 w-64 text-[#7d1418]" />
        <div className="relative flex items-center justify-between px-1 pb-3">
          <p className="font-display text-2xl text-cream">The Cirque</p>
          <p className="tracked text-[0.65rem] font-bold text-bulb">{SHOTS_PER_ROLL} exposures</p>
        </div>

        <div className="relative mx-auto aspect-[3/4] w-[74%] overflow-hidden rounded-[18px] border-[10px] border-[#17100f] bg-black shadow-[0_0_0_2px_rgb(0_0_0/0.35)]">
          <video ref={video} playsInline muted aria-label="Viewfinder" className={`h-full w-full object-cover ${mode === 'live' ? '' : 'hidden'}`} />
          {mode === 'opening' && <p className="absolute inset-0 grid place-items-center text-sm text-cream">Opening…</p>}
          {mode === 'phone' && (
            <p className="absolute inset-0 grid place-items-center px-4 text-center text-sm text-cream">
              No viewfinder here. The button opens your phone&apos;s own camera.
            </p>
          )}
          <div aria-hidden className="pointer-events-none absolute inset-0 shadow-[inset_0_0_40px_14px_rgb(0_0_0/0.75)]" />
          {blink > 0 && <div key={blink} aria-hidden className="animate-shutter pointer-events-none absolute inset-0 bg-black opacity-0" />}
          {left === 0 && <p className="absolute inset-0 grid place-items-center bg-black/90 px-4 text-center font-display text-2xl text-cream">That&apos;s the roll</p>}
        </div>

        <div className="relative mt-5 grid grid-cols-[1fr_auto_1fr] items-center">
          <div className="justify-self-start text-center">
            <p data-testid="shots-left" className="grid h-14 w-14 place-items-center rounded-full border-4 border-[#17100f] bg-cream font-display text-2xl text-stub-ink">
              {left}
              <span className="sr-only"> shots left</span>
            </p>
            <p aria-hidden className="tracked mt-1 text-[0.6rem] text-cream">Left</p>
          </div>
          {mode === 'phone' ? (
            <label
              className={`relative grid h-20 w-20 place-items-center rounded-full border-[6px] border-[#17100f] bg-cream focus-within:outline-2 focus-within:outline-offset-4 focus-within:outline-cream ${ready ? '' : 'opacity-40'}`}
            >
              <span className="sr-only">Take a photo</span>
              <input type="file" accept="image/*" capture="environment" disabled={!ready} onChange={fromPhone} className="absolute inset-0 cursor-pointer opacity-0" />
            </label>
          ) : (
            <button
              type="button"
              aria-label="Take a photo"
              aria-disabled={!ready}
              onClick={press}
              className="h-20 w-20 rounded-full border-[6px] border-[#17100f] bg-cream transition-transform focus-visible:outline-cream active:scale-90 aria-disabled:opacity-40"
            />
          )}
          <div className="justify-self-end text-center">
            {hasFlash && (
              <button
                type="button"
                aria-pressed={flash}
                onClick={() => setFlash(!flash)}
                className="grid h-14 w-14 place-items-center rounded-lg border-4 border-[#17100f] bg-[#3a0c0f] text-2xl text-cream focus-visible:outline-cream aria-pressed:bg-bulb aria-pressed:text-ink"
              >
                <span aria-hidden>⚡</span>
                <span className="sr-only">Flash</span>
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={left === 0}
          onPointerDown={(e) => {
            justDragged.current = false
            drag.current = { from: e.clientX, at: wound, moved: false }
            e.currentTarget.setPointerCapture?.(e.pointerId)
          }}
          onPointerMove={onDrag}
          onPointerUp={() => {
            justDragged.current = Boolean(drag.current?.moved)
            drag.current = null
          }}
          onPointerCancel={() => (drag.current = null)}
          onClick={() => {
            // The end of a drag counts as a click too.
            if (justDragged.current) justDragged.current = false
            else windTo(1)
          }}
          className="relative mt-5 block h-14 w-full touch-none overflow-hidden rounded-xl border-4 border-[#17100f] bg-[#241a18] focus-visible:outline-cream"
        >
          <span
            aria-hidden
            className="absolute inset-y-0 -left-40 right-0 transition-transform duration-100"
            style={{
              transform: `translateX(${wound * WIND}px)`,
              background: 'repeating-linear-gradient(90deg, #4c3a36 0 6px, #17100f 6px 12px)',
              maskImage: 'linear-gradient(90deg, transparent, #000 30%, #000 70%, transparent)',
            }}
          />
          <span className={`tracked relative rounded px-3 py-1 text-xs font-bold ${ready ? 'bg-bulb text-ink' : 'bg-[#17100f] text-cream'}`}>
            {ready ? 'Ready to shoot' : 'Wind on →'}
          </span>
        </button>
      </div>

      <p role="status" className="mt-4 min-h-12 text-center text-sm text-dust">
        {note ||
          (waiting.length
            ? `Sending ${waiting.length} ${waiting.length === 1 ? 'photo' : 'photos'}. Keep this page open.`
            : left === 0
              ? `All sent. Your photos develop ${readyWhen}.`
              : used > taken
                ? 'Got it. No peeking.'
                : 'Drag the wheel to wind on, or tap it.')}
      </p>
    </div>
  )
}
