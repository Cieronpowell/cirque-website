/** How much the device is asked to draw. `points` is how finely the record is cut along its grooves. */
export type Quality = { points: number; pixelRatio: number; samples: number }

export function qualityFor(d: {
  width: number
  pixelRatio: number
  cores?: number
  memory?: number
}): Quality {
  if ((d.cores ?? 8) <= 2 || (d.memory ?? 8) <= 3)
    return { points: 220, pixelRatio: Math.min(d.pixelRatio, 1.25), samples: 0 }
  if (d.width < 768) return { points: 340, pixelRatio: Math.min(d.pixelRatio, 2), samples: 4 }
  return { points: 460, pixelRatio: Math.min(d.pixelRatio, 1.5), samples: 4 }
}

/** Watches the frame rate and says when to draw fewer pixels. Up to three times, and never back up. */
export function pacer(slow = 26, window = 45) {
  let total = 0
  let n = 0
  let left = 3
  return (ms: number): boolean => {
    // A long gap is a hidden tab, not a slow frame.
    if (ms > 250 || left === 0) return false
    total += ms
    if (++n < window) return false
    const average = total / n
    total = n = 0
    if (average <= slow) return false
    left--
    return true
  }
}

/** Browsers with no working graphics chip draw 3D on the processor, far too slowly to enjoy. */
export const isSoftware = (renderer: string) =>
  /swiftshader|llvmpipe|softpipe|basic render/i.test(renderer)
