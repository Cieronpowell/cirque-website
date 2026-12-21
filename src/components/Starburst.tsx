/** Slowly turning starburst, the "disco" motif from design 1b. Decorative. */
export function Starburst({ className = '' }: { className?: string }) {
  const spokes = [
    [50, 2, 50, 98],
    [2, 50, 98, 50],
    [16, 16, 84, 84],
    [84, 16, 16, 84],
    [31, 5, 69, 95],
    [69, 5, 31, 95],
    [5, 31, 95, 69],
    [5, 69, 95, 31],
  ]
  return (
    <svg viewBox="0 0 100 100" aria-hidden focusable="false" className={`animate-spin-slow ${className}`}>
      <g stroke="currentColor" strokeWidth="3">
        {spokes.map(([x1, y1, x2, y2], i) => (
          <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
        ))}
      </g>
    </svg>
  )
}
