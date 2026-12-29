/** How much the device is asked to draw. Phones get fewer bulbs, not a different room. */
export type Quality = { bulbs: number; beams: number; tiles: number; crowd: number; pixelRatio: number; mirror: boolean; samples: number }

export function qualityFor(d: { width: number; pixelRatio: number; cores?: number; memory?: number }): Quality {
  const weak = (d.cores ?? 8) <= 2 || (d.memory ?? 8) <= 3
  const phone = d.width < 768
  if (weak) return { bulbs: 3200, beams: 6, tiles: 20, crowd: 60, pixelRatio: Math.min(d.pixelRatio, 1.25), mirror: false, samples: 0 }
  if (phone) return { bulbs: 5200, beams: 8, tiles: 24, crowd: 110, pixelRatio: Math.min(d.pixelRatio, 1.75), mirror: true, samples: 4 }
  return { bulbs: 9000, beams: 12, tiles: 30, crowd: 220, pixelRatio: Math.min(d.pixelRatio, 1.5), mirror: true, samples: 4 }
}

/**
 * Watches the frame rate and says when to ease off. Each step down is for good: going back up
 * would only bring the stutter back.
 */
export function pacer(steps = 3, window = 45, slow = 26) {
  let total = 0
  let n = 0
  let left = steps
  return (ms: number): boolean => {
    // A long gap is a hidden tab or a page change, not a slow frame.
    if (ms > 250 || left === 0) return false
    total += ms
    if (++n < window) return false
    const average = total / n
    total = 0
    n = 0
    if (average <= slow) return false
    left--
    return true
  }
}

/** Browsers without a working graphics chip draw 3D on the processor, far too slowly to enjoy. */
export const isSoftware = (renderer: string) => /swiftshader|llvmpipe|softpipe|basic render/i.test(renderer)
