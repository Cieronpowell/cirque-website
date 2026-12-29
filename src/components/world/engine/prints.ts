import type { WorldDJ, WorldEvent } from './types'
import type { Mask } from './formations'

/** Things drawn on a flat canvas first: lettering for the bulbs, posters, screens and the photo sheet. */

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d', { willReadFrequently: true })!] as const
}

export type Fonts = { display: string; sans: string }

/** Lettering as a black and white mask, one entry per line. `size` is the line's share of the tallest. */
export function lettering(lines: { text: string; size: number }[], fonts: Fonts, tracking = 0.02): Mask & { canvas: HTMLCanvasElement } {
  const px = 200
  const [, probe] = canvas(1, 1)
  const set = (ctx: CanvasRenderingContext2D, size: number) => {
    ctx.font = `${px * size}px ${fonts.display}`
    ctx.letterSpacing = `${px * size * tracking}px`
  }
  const rows = lines.map((l) => {
    set(probe, l.size)
    const m = probe.measureText(l.text)
    return { ...l, w: m.width, up: m.actualBoundingBoxAscent, down: m.actualBoundingBoxDescent }
  })
  const gap = 34
  const width = Math.ceil(Math.max(...rows.map((r) => r.w))) + 16
  const height = Math.ceil(rows.reduce((h, r) => h + r.up + r.down + gap, -gap)) + 16
  const [c, ctx] = canvas(width, height)
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  let y = 8
  for (const r of rows) {
    set(ctx, r.size)
    ctx.fillText(r.text, width / 2, y + r.up)
    y += r.up + r.down + gap
  }
  const data = ctx.getImageData(0, 0, width, height).data
  const alpha = new Uint8Array(width * height)
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3]
  return { alpha, width, height, canvas: c }
}

/** The light board's painted face: red channel is the letter, green its outline. */
export function signFace(mask: { canvas: HTMLCanvasElement; width: number; height: number }, pad: number) {
  const [c, ctx] = canvas(mask.width + pad * 2, mask.height + pad * 2)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, c.width, c.height)
  const tint = (colour: string) => {
    const [t, tc] = canvas(mask.width, mask.height)
    tc.drawImage(mask.canvas, 0, 0)
    tc.globalCompositeOperation = 'source-in'
    tc.fillStyle = colour
    tc.fillRect(0, 0, t.width, t.height)
    return t
  }
  const outline = tint('#0f0')
  for (let a = 0; a < 16; a++) ctx.drawImage(outline, pad + Math.cos((a * Math.PI) / 8) * 7, pad + Math.sin((a * Math.PI) / 8) * 7)
  ctx.drawImage(tint('#f00'), pad, pad)
  return c
}

export function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((done) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => done(img)
    img.onerror = () => done(null)
    img.src = src
  })
}

function cover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.width, h / img.height)
  const [sw, sh] = [w / s, h / s]
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h)
}

/** Breaks a title into lines that fit, at the largest size that keeps it to `maxLines`. */
export function fitLines(text: string, width: number, maxLines: number, sizes: number[], measure: (t: string, size: number) => number) {
  const wrap = (size: number) => {
    const lines: string[] = []
    for (const w of text.split(/\s+/)) {
      const last = lines.at(-1)
      if (last !== undefined && measure(`${last} ${w}`, size) <= width) lines[lines.length - 1] = `${last} ${w}`
      else lines.push(w)
    }
    return lines
  }
  for (const size of sizes) {
    const lines = wrap(size)
    if (lines.length <= maxLines && lines.every((l) => measure(l, size) <= width)) return { size, lines }
  }
  const size = sizes[sizes.length - 1]
  return { size, lines: wrap(size).slice(0, maxLines) }
}

export const POSTER_PX = { w: 640, h: 900 }

/** One night's poster, printed in the Cirque's own colours from the event's details and photo. */
export function drawPoster(e: WorldEvent, i: number, fonts: Fonts, photo: HTMLImageElement | null) {
  const { w, h } = POSTER_PX
  const [c, ctx] = canvas(w, h)
  const [ground, ink, pop] = [
    ['#d9cbb0', '#160b0a', '#8f171b'],
    ['#7d1519', '#eadfc9', '#160b0a'],
    ['#120b0a', '#e2d6bf', '#a81d21'],
  ][i % 3]
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, w, h)
  // Sunburst from behind the date.
  ctx.save()
  ctx.translate(w / 2, 330)
  ctx.fillStyle = pop
  ctx.globalAlpha = i % 3 === 0 ? 0.9 : 0.55
  for (let s = 0; s < 22; s++) {
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, 900, (s / 22) * Math.PI * 2, ((s + 0.5) / 22) * Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  if (photo) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(w / 2, 330, 236, 0, Math.PI * 2)
    ctx.clip()
    ctx.filter = 'grayscale(1) contrast(1.5) brightness(1.1)'
    cover(ctx, photo, w / 2 - 236, 94, 472, 472)
    ctx.filter = 'none'
    ctx.globalCompositeOperation = 'multiply'
    ctx.fillStyle = '#c22a2c'
    ctx.fillRect(0, 0, w, h)
    ctx.restore()
  } else {
    ctx.fillStyle = ground
    ctx.beginPath()
    ctx.arc(w / 2, 330, 236, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.strokeStyle = ink
  ctx.lineWidth = 9
  ctx.beginPath()
  ctx.arc(w / 2, 330, 240, 0, Math.PI * 2)
  ctx.stroke()
  const onDisc = photo ? '#efe5d0' : ink
  ctx.textAlign = 'center'
  ctx.fillStyle = onDisc
  ctx.font = `290px ${fonts.display}`
  ctx.fillText(String(Number(e.day)), w / 2, 428)
  const caps = (text: string, y: number, size: number, space: number, colour: string, max = w - 90) => {
    ctx.fillStyle = colour
    ctx.font = `700 ${size}px ${fonts.sans}`
    ctx.letterSpacing = `${space}px`
    ctx.fillText(text.toUpperCase(), w / 2 + space / 2, y, max)
    ctx.letterSpacing = '0px'
  }
  caps(e.weekday, 176, 44, 16, onDisc)
  caps(e.month, 510, 50, 18, onDisc)
  // Title block.
  ctx.fillStyle = ground
  ctx.fillRect(0, 606, w, h - 606)
  ctx.fillStyle = ink
  ctx.fillRect(34, 606, w - 68, 7)
  ctx.fillRect(34, 619, w - 68, 2)
  const { size, lines } = fitLines(e.title, w - 96, 2, [92, 80, 70, 60, 52, 44], (t, s) => {
    ctx.font = `${s}px ${fonts.display}`
    return ctx.measureText(t).width
  })
  ctx.font = `${size}px ${fonts.display}`
  ctx.fillStyle = ink
  const block = lines.length * size * 1.04
  lines.forEach((l, n) => ctx.fillText(l, w / 2, 725 - block / 2 + size * (0.86 + n * 1.04), w - 80))
  caps(e.where || 'Whistler', 846, 27, 7, i % 3 === 1 ? ink : i % 3 === 2 ? '#d5494a' : pop)
  ctx.strokeStyle = ink
  ctx.lineWidth = 4
  ctx.strokeRect(20, 20, w - 40, h - 40)
  // Wear: specks of missing ink.
  ctx.fillStyle = ground
  for (let n = 0; n < 500; n++) {
    const k = Math.sin(n * 91.7 + i * 13) * 43758.5
    const j = Math.sin(n * 37.3 + i * 7) * 24634.6
    ctx.globalAlpha = 0.5
    ctx.fillRect((k - Math.floor(k)) * w, (j - Math.floor(j)) * h, 2, 2)
  }
  return c
}

export function drawScreen(dj: WorldDJ, fonts: Fonts, photo: HTMLImageElement | null) {
  const [c, ctx] = canvas(312, 468)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, 312, 468)
  if (photo) {
    ctx.filter = 'grayscale(1) contrast(1.35) brightness(1.15)'
    cover(ctx, photo, 0, 0, 312, 468)
    ctx.filter = 'none'
  }
  const fade = ctx.createLinearGradient(0, 260, 0, 468)
  fade.addColorStop(0, 'rgba(0,0,0,0)')
  fade.addColorStop(0.6, 'rgba(0,0,0,0.92)')
  ctx.fillStyle = fade
  ctx.fillRect(0, 260, 312, 208)
  const { size, lines } = fitLines(dj.name, 280, 2, [62, 54, 46, 38, 32], (t, s) => {
    ctx.font = `${s}px ${fonts.display}`
    return ctx.measureText(t).width
  })
  ctx.font = `${size}px ${fonts.display}`
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  lines.forEach((l, n) => ctx.fillText(l, 156, 446 - (lines.length - 1 - n) * size, 290))
  return c
}

/** Photos from past nights on one sheet, so the bursting ball is a single draw. */
export async function photoSheet(urls: string[], grid: number, cell: number) {
  const [c, ctx] = canvas(grid * cell, grid * cell)
  ctx.fillStyle = '#2a0a0c'
  ctx.fillRect(0, 0, c.width, c.height)
  const images = (await Promise.all(urls.slice(0, grid * grid).map(loadImage))).filter((i) => i !== null)
  if (!images.length) return null
  for (let n = 0; n < grid * grid; n++) {
    // The sheet is read bottom row first.
    const x = (n % grid) * cell
    const y = (grid - 1 - Math.floor(n / grid)) * cell
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, cell, cell)
    ctx.clip()
    cover(ctx, images[n % images.length], x, y, cell, cell)
    ctx.restore()
  }
  return c
}
