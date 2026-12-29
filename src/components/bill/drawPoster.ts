import type { Poster } from '@/lib/bill/posters'

export type Sheet = { width: number; height: number; top: number; bottom: number }

/** Shares out the height between the giant lines: short words get taller letters, but never all of it. */
export function lineHeights(widthsPerHeight: number[], space: number) {
  const pull = widthsPerHeight.map((w) => Math.pow(1 / w, 0.62))
  const total = pull.reduce((a, b) => a + b, 0)
  return pull.map((p) => (p / total) * space)
}

type Fonts = { giant: string; ornate: string; small: string }

/**
 * Prints a poster as a stencil, not a picture: red is the title, green is the last giant line (the
 * date) and blue is the small print. The shader picks the inks, so one print can melt, glow or echo.
 */
export function drawPoster(canvas: HTMLCanvasElement, poster: Poster, sheet: Sheet, scale: number, fonts: Fonts) {
  canvas.width = Math.round(sheet.width * scale)
  canvas.height = Math.round(sheet.height * scale)
  const c = canvas.getContext('2d', { willReadFrequently: false })!
  c.scale(scale, scale)
  c.fillStyle = '#000'
  c.fillRect(0, 0, sheet.width, sheet.height)
  c.textBaseline = 'alphabetic'

  const wide = sheet.width > sheet.height
  const margin = wide ? sheet.width * 0.035 : 14
  const inner = sheet.width - margin * 2
  const print = wide ? 17 : 12

  c.fillStyle = '#00f'
  c.font = `700 ${print}px ${fonts.small}`
  c.letterSpacing = `${print * 0.2}px`
  let y = sheet.top + print * 1.7
  c.textAlign = 'left'
  c.fillText(poster.top[0].toUpperCase(), margin, y)
  c.textAlign = 'right'
  c.fillText(poster.top[1].toUpperCase(), sheet.width - margin + print * 0.2, y)
  y += print * 0.9

  // The line-up sits at the foot, wrapped by name so no name is split.
  c.textAlign = 'center'
  const names = wrap(poster.small.map((n) => n.toUpperCase()), (t) => c.measureText(t).width, inner)
  const foot = names.length && names.length * print * 1.55 + print
  names.forEach((line, i) => {
    c.fillText(line, sheet.width / 2, sheet.height - sheet.bottom - foot + print * 2.2 + i * print * 1.55)
  })
  c.letterSpacing = '0px'

  const gap = wide ? 16 : 11
  const count = poster.lines.length
  const space = sheet.height - sheet.bottom - foot - y - gap * count
  c.textAlign = 'left'
  const boxes = poster.lines.map((text, i) => {
    const dated = poster.act !== 'curtain' && poster.act !== 'bulbs' && i === count - 1
    const font = `${dated || poster.act === 'curtain' ? fonts.ornate : fonts.giant}`
    c.font = `400 200px ${font}`
    const m = c.measureText(text)
    return { text, font, dated, left: m.actualBoundingBoxLeft, up: m.actualBoundingBoxAscent, w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent }
  })
  // On the opener the "The" stays small, so the name itself is as big as the screen allows.
  const heights = poster.act === 'curtain' ? [space * 0.22, space * 0.78] : lineHeights(boxes.map((b) => b.w / b.h), space)
  boxes.forEach((b, i) => {
    c.save()
    c.translate(margin, y + gap)
    c.scale(inner / b.w, heights[i] / b.h)
    c.font = `400 200px ${b.font}`
    c.fillStyle = b.dated ? '#0f0' : '#f00'
    c.fillText(b.text, b.left, b.up)
    c.restore()
    y += heights[i] + gap
  })
}

/** Fits names onto centred lines, joined by a dot. */
export function wrap(names: string[], measure: (text: string) => number, width: number) {
  const lines: string[] = []
  for (const name of names) {
    const last = lines[lines.length - 1]
    const joined = last ? `${last} · ${name}` : name
    if (last && measure(joined) <= width) lines[lines.length - 1] = joined
    else lines.push(name)
  }
  return lines
}

/**
 * For every spot on the sheet, how far up the nearest ink is: what a drip needs to know. Red is the
 * distance (0 touching, 255 is a third of the sheet or more) and green is set under the date's ink.
 */
export function dripMap(pixels: Uint8ClampedArray, width: number, height: number) {
  const out = new Uint8Array(width * height * 4)
  const far = height / 3
  for (let x = 0; x < width; x++) {
    let since = far
    let dated = 0
    for (let y = 0; y < height; y++) {
      const i = (y * width + x) * 4
      if (pixels[i] > 127 || pixels[i + 1] > 127) {
        since = 0
        dated = pixels[i + 1] > 127 ? 255 : 0
      } else since++
      out[i] = Math.min(255, Math.round((since / far) * 255))
      out[i + 1] = dated
      out[i + 3] = 255
    }
  }
  return out
}
