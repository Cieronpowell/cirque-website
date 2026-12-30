import { acrobat, layoutPyramid, OUTLINE, HEADROOM } from '@/lib/crews/pyramid'

/** The crew as a human pyramid: one acrobat per ticket, and outlines for the places left. */
export function Pyramid({ count, className = '' }: { count: number; className?: string }) {
  const { width, height, spots, more } = layoutPyramid(count)
  const pad = 12
  const label = `A human pyramid of ${count} ${count === 1 ? 'person' : 'people'}`
  return (
    <figure className={className} data-testid="pyramid" data-count={count}>
      <svg viewBox={`${-pad} ${HEADROOM - height - pad} ${width + pad * 2} ${height + pad * 2 - HEADROOM + 30}`} role="img" aria-label={label} className="block h-auto w-full overflow-visible">
        <ellipse cx={width / 2} cy={3} rx={width / 2 + 4} ry={9} fill="#6e1418" />
        <ellipse cx={width / 2} cy={0} rx={width / 2 + 4} ry={8} fill="#9e1b1f" />
        {/* Bottom row first, so each row's feet are in front of the shoulders they stand on. */}
        {spots.map(({ x, y, index, free }, i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            {index === null ? (
              <path d={OUTLINE} fill="none" stroke="currentColor" strokeWidth={1.6} strokeDasharray="4 4" strokeLinecap="round" opacity={0.55} />
            ) : (
              <g className="animate-climb" style={{ animationDelay: `${Math.min(index, 14) * 90}ms` }}>
                {acrobat(index, free).map((s, n) => (
                  <path key={n} d={s.d} fill={s.fill ?? 'none'} stroke={s.stroke} strokeWidth={s.width} strokeLinecap="round" strokeLinejoin="round" />
                ))}
              </g>
            )}
          </g>
        ))}
      </svg>
      {more > 0 && <figcaption className="tracked mt-2 text-center text-xs">and {more} more on the ground</figcaption>}
    </figure>
  )
}
