/** Sweeping red beams and a disco ball for the hero background. */
export function StageLights() {
  const beams = [
    { left: '18%', delay: '0s', rotate: '-25deg' },
    { left: '35%', delay: '-3s', rotate: '15deg' },
    { left: '65%', delay: '-5s', rotate: '-15deg' },
    { left: '82%', delay: '-1.5s', rotate: '25deg' },
  ]
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {beams.map((b, i) => (
        <div
          key={i}
          className="animate-sweep absolute bottom-[10%] h-[85%] w-24 origin-bottom"
          style={{
            left: b.left,
            animationDelay: b.delay,
            rotate: b.rotate,
            background: 'linear-gradient(to top, rgb(255 60 60 / 0.55), transparent 85%)',
            clipPath: 'polygon(45% 100%, 55% 100%, 100% 0, 0 0)',
            filter: 'blur(6px)',
          }}
        />
      ))}
      <div className="absolute left-[18%] top-[18%] h-px w-px">
        <div className="absolute left-1/2 top-[-200px] h-[150px] w-px bg-cream/30" />
        <div
          className="animate-twinkle h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_0_60px_rgb(255_60_60/0.6)]"
          style={{
            background:
              'repeating-conic-gradient(from 10deg, #f3d6d6 0 8deg, #7a0a12 8deg 16deg), radial-gradient(circle, #fff, #c1121f)',
            backgroundBlendMode: 'multiply',
          }}
        />
      </div>
    </div>
  )
}
