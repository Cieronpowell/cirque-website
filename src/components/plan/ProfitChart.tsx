'use client'

import type { PointerEvent } from 'react'

type Props = {
  points: Array<{ people: number; profit: number }>
  people: number
  capacity: number
  /** Where profit starts, or null to leave the marker off. */
  need: number | null
  dollars: (cents: number) => string
  onPick: (people: number) => void
}

/** Profit against turnout. Press or drag on it to pick a turnout; the slider under it does the same for keyboards. */
export function ProfitChart({ points, people, capacity, need, dollars, onPick }: Props) {
  const profits = points.map((p) => p.profit)
  const top = Math.max(0, ...profits)
  const bottom = Math.min(0, ...profits)
  const span = top - bottom || 1
  const x = (n: number) => (capacity ? (n / capacity) * 100 : 0)
  const y = (cents: number) => ((top - cents) / span) * 100
  const zero = y(0)
  const line = points.map((p) => `${x(p.people)},${y(p.profit)}`).join(' ')
  const area = `0,${zero} ${line} 100,${zero}`

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    if (!box.width) return
    onPick(Math.round(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * capacity))
  }
  // The nearest worked-out point is close enough for the dot.
  const here = points.reduce((a, b) => (Math.abs(b.people - people) < Math.abs(a.people - people) ? b : a))

  return (
    <figure className="plan-chart">
      <div
        className="plan-plot"
        aria-hidden="true"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId)
          pick(e)
        }}
        onPointerMove={(e) => e.buttons > 0 && pick(e)}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <clipPath id="plan-above">
            <rect x="0" y="0" width="100" height={zero} />
          </clipPath>
          <clipPath id="plan-below">
            <rect x="0" y={zero} width="100" height={100 - zero} />
          </clipPath>
          <polygon className="plan-win" points={area} clipPath="url(#plan-above)" />
          <polygon className="plan-lose" points={area} clipPath="url(#plan-below)" />
          <line className="plan-zero" x1="0" x2="100" y1={zero} y2={zero} />
          <polyline className="plan-curve" points={line} />
          <line className="plan-here" x1={x(people)} x2={x(people)} y1="0" y2="100" />
        </svg>
        <span className="plan-dot" style={{ left: `${x(people)}%`, top: `${y(here.profit)}%` }} />
        {top > 0 && <span className="plan-axis" style={{ top: 0 }}>{dollars(top)}</span>}
        {bottom < 0 && <span className="plan-axis" style={{ bottom: 0 }}>{dollars(bottom)}</span>}
      </div>
      <figcaption>
        <span>0</span>
        {need !== null && need > 0 && x(need) > 12 && x(need) < 82 && (
          <span className="plan-need" style={{ left: `${x(need)}%` }}>
            {need} covers it
          </span>
        )}
        <span>{capacity} people</span>
      </figcaption>
    </figure>
  )
}
