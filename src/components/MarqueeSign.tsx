import type { ReactNode } from 'react'

function Bulbs({ count, edge }: { count: number; edge: 'top' | 'bottom' }) {
  return (
    <div aria-hidden className={`absolute inset-x-2 flex justify-between ${edge === 'top' ? '-top-[7px]' : '-bottom-[7px]'}`}>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="animate-chase h-3 w-3 rounded-full bg-bulb shadow-[0_0_10px_2px_rgb(242_190_90/0.8)]"
          style={{ animationDelay: `${-(i % 3) * 0.4}s` }}
        />
      ))}
    </div>
  )
}

/**
 * A box framed by chasing light bulbs, top and bottom (design 1b). Used sparingly: the home
 * page sign and the "Never miss a show" prompt.
 */
export function MarqueeSign({ children, className = '', bulbs = 16 }: { children: ReactNode; className?: string; bulbs?: number }) {
  return (
    <div className={`relative border-2 border-oxblood bg-ink/60 text-center ${className}`}>
      <Bulbs count={bulbs} edge="top" />
      <Bulbs count={bulbs} edge="bottom" />
      {children}
    </div>
  )
}
