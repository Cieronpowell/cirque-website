/** Red theatre curtains pulled back at the top corners of the hero. */
export function Curtains() {
  const drape =
    'repeating-linear-gradient(90deg, #7a0a12 0 14px, #b3121e 14px 26px, #5a060c 26px 34px)'
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-10 h-full">
      <div
        className="absolute left-0 top-0 h-full w-[14%] min-w-16 origin-top-left shadow-2xl"
        style={{ background: drape, clipPath: 'polygon(0 0, 100% 0, 35% 30%, 12% 60%, 0 62%)' }}
      />
      <div
        className="absolute right-0 top-0 h-full w-[14%] min-w-16 shadow-2xl"
        style={{ background: drape, clipPath: 'polygon(0 0, 100% 0, 100% 62%, 88% 60%, 65% 30%)' }}
      />
      <div
        className="absolute inset-x-0 top-0 h-6"
        style={{
          background:
            'radial-gradient(circle at 50% 0, #b3121e 70%, transparent 72%) 0 0 / 40px 24px repeat-x',
        }}
      />
    </div>
  )
}
