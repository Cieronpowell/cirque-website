/** Silhouetted crowd with raised hands along the bottom of the hero. */
export function Crowd({ className }: { className?: string }) {
  const heads = Array.from({ length: 34 }, (_, i) => {
    const x = i * 24 + ((i * 7) % 11)
    const y = 40 + ((i * 13) % 22)
    const r = 11 + ((i * 5) % 5)
    const hand = i % 4 === 1 ? (i % 8 === 1 ? -1 : 1) : 0
    return { x, y, r, hand }
  })
  return (
    <svg viewBox="0 0 820 120" preserveAspectRatio="none" className={className} aria-hidden>
      <g fill="#0b0304">
        {heads.map((h, i) => (
          <g key={i}>
            <circle cx={h.x} cy={h.y} r={h.r} />
            <rect x={h.x - h.r * 1.4} y={h.y + h.r * 0.6} width={h.r * 2.8} height={120} rx={h.r} />
            {h.hand !== 0 && (
              <path
                d={`M${h.x + h.hand * 8} ${h.y + 10} L${h.x + h.hand * 22} ${h.y - 38}`}
                stroke="#0b0304"
                strokeWidth={7}
                strokeLinecap="round"
              />
            )}
          </g>
        ))}
      </g>
    </svg>
  )
}
