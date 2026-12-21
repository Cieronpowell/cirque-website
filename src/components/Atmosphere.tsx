/**
 * Site-wide texture for design 1b: the SVG filter behind the `rough` utility, plus a fixed
 * film-grain and vignette layer over every page. Purely decorative, so hidden from assistive
 * tech and never catches clicks. The grain is a small tiled SVG, rasterised once, so it stays
 * cheap on phones.
 */
export const GRAIN_TILE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.9 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23g)'/%3E%3C/svg%3E\")"

export function Atmosphere() {
  return (
    <>
      <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
        <filter id="rough">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="4" />
        </filter>
      </svg>
      <div
        aria-hidden
        data-testid="atmosphere"
        className="pointer-events-none fixed inset-0 z-40 opacity-35 mix-blend-overlay"
        style={{ backgroundImage: GRAIN_TILE }}
      />
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-40 shadow-[inset_0_0_160px_rgb(0_0_0/0.6)]"
      />
    </>
  )
}
