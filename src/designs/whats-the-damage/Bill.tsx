'use client'

import Link from '@/components/SiteLink'
import { useEffect, useRef, useState } from 'react'

import { beatLink, billAmount, billFor, type Damage } from './lib/bill'
import { billImage } from './billImage'

const stamp = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', dateStyle: 'medium', timeStyle: 'short' }).format(new Date())

/** The itemised bill for everything the visitor broke, printed like a bar receipt. */
export function Bill({ damage, beat, onAgain }: { damage: Damage; beat: number | null; onAgain: () => void }) {
  const { lines, total } = billFor(damage)
  const [when] = useState(stamp)
  const [note, setNote] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  // The game has gone, so take keyboard and screen reader users to what replaced it.
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])

  const send = async () => {
    const url = beatLink(window.location.origin, total)
    const text = `I did ${billAmount(total)} of damage at the Cirque. Beat it.`
    try {
      const picture = await billImage(lines, total, when).catch(() => null)
      if (picture && navigator.canShare?.({ files: [picture] })) return await navigator.share({ files: [picture], text: `${text} ${url}` })
      if (navigator.share) return await navigator.share({ text, url })
      await navigator.clipboard.writeText(`${text} ${url}`)
      setNote('Link copied. Paste it to a friend.')
    } catch (e) {
      // Closing the share sheet isn't a problem.
      if ((e as Error).name !== 'AbortError') setNote(`Copy this link: ${url}`)
    }
  }

  return (
    <section aria-label="Your bill" className="damage-bill absolute inset-x-0 bottom-0 z-20 mx-auto w-[min(23rem,calc(100%-2rem))] md:inset-x-auto md:right-[7%] md:w-96">
      <div className="damage-paper px-6 pb-7 pt-8 text-stub-ink">
        <h2 ref={heading} tabIndex={-1} className="text-center font-display text-3xl outline-none">
          The Cirque
        </h2>
        <p className="mt-1 text-center font-mono text-xs uppercase">Whistler, BC · {when}</p>
        <dl className="mt-4 border-y-2 border-dashed border-stub-ink/50 py-3 font-mono text-[0.8rem] leading-6">
          {lines.map((l) => (
            <div key={l.label} className="flex justify-between gap-3">
              <dt>{l.label}</dt>
              <dd>{billAmount(l.amount)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 flex items-baseline justify-between font-display">
          <span className="text-lg">The damage</span>
          <span data-testid="bill-total" className="text-4xl">
            {billAmount(total)}
          </span>
        </p>
        <p className="mt-2 text-center">
          <span className="stamp -rotate-3 text-oxblood">On the house</span>
        </p>
        {beat !== null && (
          <p className="mt-3 text-center font-mono text-xs">
            {total > beat ? `Your friend managed ${billAmount(beat)}. You win.` : `Your friend did ${billAmount(beat)}. Hit it harder.`}
          </p>
        )}
        <button type="button" onClick={send} className="tracked mt-4 block min-h-12 w-full bg-oxblood px-4 text-sm font-bold text-cream hover:bg-circus">
          Send the bill
        </button>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Link href="/events" className="tracked flex min-h-11 items-center justify-center border-2 border-stub-ink text-xs font-bold hover:bg-stub-ink hover:text-cream">
            Tickets
          </Link>
          <button type="button" onClick={onAgain} className="tracked min-h-11 border-2 border-stub-ink text-xs font-bold hover:bg-stub-ink hover:text-cream">
            Go again
          </button>
        </div>
        <p role="status" className="mt-2 break-words text-center font-mono text-xs empty:hidden">
          {note}
        </p>
      </div>
    </section>
  )
}
