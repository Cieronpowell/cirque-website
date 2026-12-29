import type { Night } from '../night'
import type { Side } from '../tune'
import { TRACK } from './path'

export type Fonts = { block: string }
/** `offset` is how far along from the middle of its group. */
export type Word = { text: string; track: number; offset: number; width: number; height: number }

const upper = (s: string) => s.toLocaleUpperCase('en')

/** Splits a name over two lines: at a space if it has one, or in half when it's short enough to read. */
export function stack(name: string): string[] {
  const words = upper(name).trim().split(/\s+/)
  if (words.length > 1) {
    // The split that leaves the two lines closest in length.
    let best = [words[0], words.slice(1).join(' ')]
    for (let i = 2; i < words.length; i++) {
      const next = [words.slice(0, i).join(' '), words.slice(i).join(' ')]
      if (Math.max(...next.map((l) => l.length)) < Math.max(...best.map((l) => l.length))) best = next
    }
    return best
  }
  const [word] = words
  return word.length <= 6 && word.length > 3 ? [word.slice(0, Math.ceil(word.length / 2)), word.slice(Math.ceil(word.length / 2))] : [word]
}

/** Everything pressed into the vinyl, spread along it. */
export function words(night: Night): Word[] {
  const block = (lines: string[], track: number, width: number, total: number): Word[] => {
    const height = total / lines.length
    return lines.map((text, i) => ({ text, track, offset: (lines.length - 1 - 2 * i) * (height / 2), width, height: height * 0.88 }))
  }
  return [
    ...block(stack(night.name), TRACK.name, 62, 76),
    ...block([night.day, upper(night.month)], TRACK.date, 60, 78),
    ...block(stack(night.venue), TRACK.venue, 70, 66),
    ...block(night.lineup.slice(0, 5).map(upper), TRACK.lineup, 70, 88),
  ]
}

function canvas(width: number, height: number) {
  const el = document.createElement('canvas')
  el.width = width
  el.height = height
  return [el, el.getContext('2d')!] as const
}

/** Draws text stretched to fill a box exactly. */
function fill(c: CanvasRenderingContext2D, text: string, font: string, x: number, y: number, w: number, h: number) {
  c.save()
  c.font = `900 200px ${font}`
  c.textBaseline = 'alphabetic'
  c.textAlign = 'left'
  const m = c.measureText(text)
  const tall = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent
  const wide = m.actualBoundingBoxLeft + m.actualBoundingBoxRight
  c.translate(x, y)
  c.scale(w / wide, h / tall)
  c.fillText(text, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent)
  c.restore()
}

export const ROW = 256
/** One row per word, white on black, slightly soft so the grooves climb each letter instead of jumping. */
export function wordSheet(list: Word[], fonts: Fonts) {
  const [el, c] = canvas(1024, ROW * list.length)
  c.fillStyle = '#000'
  c.fillRect(0, 0, el.width, el.height)
  c.fillStyle = '#fff'
  list.forEach((w, i) => fill(c, w.text, fonts.block, 24, i * ROW + 16, 976, ROW - 32))
  return el
}

/** The label and the smooth ring round it, where the cutter scratches a message by hand. */
export function labelPrint(night: Night, side: Side, fonts: Fonts, size: number) {
  const [el, c] = canvas(size, size)
  const u = size / 232
  c.scale(u, u)
  c.translate(116, 116)
  const paper = side === 'A' ? '#ddd0b8' : '#a81c20'
  const ink = side === 'A' ? '#17100e' : '#e8dcc6'
  const stamp = side === 'A' ? '#8c0c12' : '#e8dcc6'
  const ring = (r: number) => {
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
  }
  c.fillStyle = '#120406'
  c.fillRect(-116, -116, 232, 232)

  // The scratched message, in the run-out.
  const message = `${upper(night.presents)}  ·  ${upper(night.name)}  ·  ${night.day} ${upper(night.month)}  ·  ${upper(night.venue)}  ·  `
  c.fillStyle = 'rgb(226 214 191 / 0.55)'
  c.font = `600 6.4px ${fonts.block}`
  c.textAlign = 'center'
  const text = message.repeat(Math.max(1, Math.round(118 / message.length)))
  ;[...text].forEach((ch, i) => {
    c.save()
    c.rotate((i / text.length) * Math.PI * 2)
    c.translate(0, -106)
    // Nobody scratches in a straight line.
    c.rotate(Math.sin(i * 12.9) * 0.09)
    c.fillText(ch, 0, Math.sin(i * 7.7) * 0.5)
    c.restore()
  })

  c.fillStyle = paper
  ring(100)
  c.fill()
  c.save()
  c.clip()
  // Paper: faint fibres and a worn edge.
  for (let i = 0; i < 1600; i++) {
    const a = i * 2.399963
    const r = Math.sqrt(i / 1600) * 100
    c.fillStyle = i % 3 ? 'rgb(40 20 12 / 0.05)' : 'rgb(255 255 255 / 0.07)'
    c.fillRect(Math.cos(a) * r, Math.sin(a) * r, 0.5 + (i % 5) * 0.5, 0.5)
  }
  const worn = c.createRadialGradient(0, 0, 60, 0, 0, 100)
  worn.addColorStop(0, 'rgb(40 16 10 / 0)')
  worn.addColorStop(1, 'rgb(40 16 10 / 0.32)')
  c.fillStyle = worn
  c.fillRect(-100, -100, 200, 200)
  c.restore()
  c.strokeStyle = ink
  c.globalAlpha = 0.5
  c.lineWidth = 0.5
  ring(94)
  c.stroke()
  ring(17)
  c.stroke()
  c.globalAlpha = 1

  // The name is stamped twice, a touch out of line, the way a rubber stamp lands.
  c.save()
  c.rotate(-0.035)
  c.fillStyle = stamp
  c.globalAlpha = 0.22
  fill(c, upper(night.name), fonts.block, -74.5, -61, 150, 39)
  c.globalAlpha = 0.95
  fill(c, upper(night.name), fonts.block, -75.5, -62, 150, 39)
  c.restore()

  c.fillStyle = ink
  c.textAlign = 'center'
  c.font = `700 7px ${fonts.block}`
  c.fillText(upper(night.presents), 0, -70)
  c.textAlign = 'left'
  c.font = `900 15px ${fonts.block}`
  c.fillText(`${night.day} ${upper(night.month)}`, -80, 5)
  c.textAlign = 'right'
  c.fillText(`SIDE ${side}`, 80, 5)
  c.textAlign = 'center'
  c.font = `900 12px ${fonts.block}`
  c.fillText(upper(night.venue), 0, 38, 150)
  c.font = `700 7px ${fonts.block}`
  night.lineup.slice(0, 5).forEach((name, i) => c.fillText(upper(name), 0, 52 + i * 9.5, 120 - i * 8))

  // Spindle hole.
  c.fillStyle = '#050303'
  ring(4.4)
  c.fill()
  return el
}
