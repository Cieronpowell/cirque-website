import { eventDateParts } from '@/lib/format'

/** Points round a circle, alternating between two radii: a scalloped edge, or an octagon when they match. */
const ring = (points: number, outer: number, inner: number) =>
  Array.from({ length: points }, (_, i) => {
    const angle = (i / points) * 2 * Math.PI
    const r = i % 2 ? inner : outer
    return `${(60 + r * Math.cos(angle)).toFixed(1)},${(60 + r * Math.sin(angle)).toFixed(1)}`
  }).join(' ')

const EDGES = [
  <circle key="round" cx="60" cy="60" r="55" />,
  <polygon key="scalloped" points={ring(48, 57, 52)} />,
  <polygon key="octagon" points={ring(8, 57, 57)} transform="rotate(22.5 60 60)" />,
]
const INKS = ['text-oxblood', 'text-sepia', 'text-circus']

/** The ink mark for one night. Its shape, ink and tilt come from the event, so it never changes. Decorative. */
export function InkStamp({ eventId, date }: { eventId: number; date: string }) {
  const { day, month, year } = eventDateParts(date)
  const path = `stamp-ring-${eventId}`
  return (
    <svg
      viewBox="0 0 120 120"
      aria-hidden
      className={`rough h-full w-full ${INKS[Math.floor(eventId / 3) % INKS.length]}`}
      style={{ transform: `rotate(${((eventId * 37) % 41) - 20}deg)` }}
    >
      <defs>
        <path id={path} d="M60,60 m-42,0 a42,42 0 1,1 84,0 a42,42 0 1,1 -84,0" />
      </defs>
      <g fill="none" stroke="currentColor" strokeWidth="3.5" opacity="0.9">
        {EDGES[eventId % EDGES.length]}
        <circle cx="60" cy="60" r="35" strokeWidth="1.5" />
      </g>
      <g fill="currentColor" textAnchor="middle" opacity="0.9">
        <text fontSize="11" fontWeight="700" textAnchor="start">
          <textPath href={`#${path}`} textLength="258">
            THE CIRQUE ★ WHISTLER ★{' '}
          </textPath>
        </text>
        <text x="60" y="68" fontSize="32" className="font-display">
          {Number(day)}
        </text>
        <text x="60" y="82" fontSize="10" fontWeight="700">
          {month} {year}
        </text>
        <text x="60" y="41" fontSize="10">
          ★
        </text>
      </g>
    </svg>
  )
}
