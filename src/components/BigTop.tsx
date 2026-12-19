/** Striped circus tent drawn in SVG, sitting behind the wordmark. */
export function BigTop({ className }: { className?: string }) {
  const stripes = Array.from({ length: 12 }, (_, i) => i)
  return (
    <svg viewBox="0 0 800 360" className={className} aria-hidden>
      <defs>
        <radialGradient id="tentGlow" cx="50%" cy="80%" r="60%">
          <stop offset="0%" stopColor="#ff3b3b" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ff3b3b" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="400" cy="300" rx="380" ry="90" fill="url(#tentGlow)" />
      {/* roof */}
      {stripes.map((i) => {
        const x0 = 60 + (i * 680) / 12
        const x1 = 60 + ((i + 1) * 680) / 12
        return (
          <path
            key={i}
            d={`M400 60 L${x0} 210 L${x1} 210 Z`}
            fill={i % 2 ? '#e9d8bb' : '#b3121e'}
            opacity={0.9}
          />
        )
      })}
      {/* walls */}
      {stripes.map((i) => {
        const x0 = 110 + (i * 580) / 12
        const x1 = 110 + ((i + 1) * 580) / 12
        return (
          <rect
            key={`w${i}`}
            x={x0}
            y={210}
            width={x1 - x0}
            height={110}
            fill={i % 2 ? '#d9c39f' : '#8e0d18'}
            opacity={0.55}
          />
        )
      })}
      {/* scalloped trim */}
      <path
        d={Array.from({ length: 17 }, (_, i) => {
          const x = 60 + i * 42.5
          return `${i === 0 ? 'M' : ''}${x} 210 q21.25 22 42.5 0`
        }).join(' ')}
        fill="#b3121e"
        stroke="#e9d8bb"
        strokeWidth="2"
      />
      {/* doorway glow */}
      <path d="M360 320 L400 230 L440 320 Z" fill="#ff4d4d" opacity="0.6" />
      {/* pole + flag */}
      <line x1="400" y1="20" x2="400" y2="60" stroke="#e9d8bb" strokeWidth="3" />
      <path d="M400 20 L440 30 L400 40 Z" fill="#c1121f" />
    </svg>
  )
}
