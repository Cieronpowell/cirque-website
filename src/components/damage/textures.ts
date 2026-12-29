import * as THREE from 'three'

import type { DamageEvent } from '@/lib/damage/events'

const fonts = () => {
  const style = getComputedStyle(document.documentElement)
  return {
    display: style.getPropertyValue('--font-rye').trim() || 'Rye, serif',
    sans: style.getPropertyValue('--font-josefin').trim() || 'Josefin Sans, sans-serif',
  }
}

/** Canvas text uses whatever has loaded, so wait for the site's fonts first. */
export async function loadFonts() {
  const f = fonts()
  await Promise.allSettled([document.fonts?.load(`40px ${f.display}`), document.fonts?.load(`700 40px ${f.sans}`), document.fonts?.load(`600 40px ${f.sans}`)])
}

function canvas(width: number, height: number) {
  const el = document.createElement('canvas')
  el.width = width
  el.height = height
  return { el, c: el.getContext('2d')! }
}

function texture(el: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

const picture = (src: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const img = new Image()
    img.onload = () => done(img)
    img.onerror = () => done(null)
    img.src = src
  })

/** Wraps words to a width, at most `most` lines. */
export function wrap(c: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, width: number, most: number) {
  const lines: string[] = []
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines[lines.length - 1]
    if (last !== undefined && (c.measureText(`${last} ${word}`).width <= width || lines.length === most)) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines
}

/** The poster in a case: the event's own picture if it has one, and always its date, name and place. */
export async function posterTexture(event: DamageEvent, width: number, height: number) {
  const scale = 1000 / Math.max(width, height)
  const [w, h] = [Math.round(width * scale), Math.round(height * scale)]
  const { el, c } = canvas(w, h)
  const f = fonts()
  const tall = h > w * 0.9
  const glow = c.createRadialGradient(w / 2, h * 0.3, 0, w / 2, h * 0.3, Math.max(w, h) * 0.9)
  glow.addColorStop(0, '#d8262b')
  glow.addColorStop(0.45, '#7d1418')
  glow.addColorStop(1, '#1d0607')
  c.fillStyle = glow
  c.fillRect(0, 0, w, h)
  // Sunburst behind the type.
  c.save()
  c.translate(w / 2, h * 0.36)
  c.fillStyle = 'rgba(255,196,120,0.10)'
  for (let i = 0; i < 24; i++) {
    c.rotate(Math.PI / 12)
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(-w * 0.13, -w * 1.7)
    c.lineTo(w * 0.13 * 0.1, -w * 1.7)
    c.fill()
  }
  c.restore()
  const img = event.image ? await picture(event.image) : null
  if (img) {
    const cover = Math.max(w / img.width, h / img.height)
    c.globalAlpha = 0.55
    c.globalCompositeOperation = 'luminosity'
    c.drawImage(img, (w - img.width * cover) / 2, (h - img.height * cover) / 2, img.width * cover, img.height * cover)
    c.globalAlpha = 1
    c.globalCompositeOperation = 'source-over'
    c.fillStyle = 'rgba(20,4,5,0.45)'
    c.fillRect(0, 0, w, h)
  }
  const cream = '#f3e4c4'
  c.fillStyle = cream
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'
  const unit = tall ? w / 10 : h / 7.2
  const spaced = (text: string, y: number, size: number, x = w / 2, most = w * 0.86) => {
    c.font = `700 ${size}px ${f.sans}`
    c.letterSpacing = `${size * 0.2}px`
    c.fillText(text.toUpperCase(), x + size * 0.1, y, most)
    c.letterSpacing = '0px'
  }
  const title = (x: number, y: number, room: number, size: number, lines: number, align: 'top' | 'middle') => {
    let px = size
    let set: string[] = []
    for (; px > size * 0.45; px *= 0.92) {
      c.font = `${px}px ${f.display}`
      set = wrap(c, event.title, room, lines)
      if (set.every((l) => c.measureText(l).width <= room)) break
    }
    const start = align === 'middle' ? y - ((set.length - 1) * px * 1.02) / 2 + px * 0.35 : y + px * 0.8
    set.forEach((l, i) => c.fillText(l, x, start + i * px * 1.02, room))
    return start + (set.length - 1) * px * 1.02
  }
  if (tall) {
    spaced(event.weekday, h * 0.12, unit * 0.75)
    c.font = `${unit * 4.6}px ${f.display}`
    c.fillText(event.day, w / 2, h * 0.12 + unit * 4.2)
    spaced(event.month, h * 0.12 + unit * 5.3, unit * 0.75)
    const end = title(w / 2, h * 0.12 + unit * 6.4, w * 0.84, unit * 1.45, 3, 'top')
    spaced(event.place, Math.max(end + unit * 0.95, h * 0.8), unit * 0.48)
  } else {
    const left = w * 0.17
    c.fillStyle = 'rgba(13,4,4,0.35)'
    c.fillRect(0, 0, w * 0.34, h)
    c.fillStyle = cream
    spaced(event.weekday, h * 0.25, unit * 0.72, left, w * 0.3)
    c.font = `${unit * 3}px ${f.display}`
    c.fillText(event.day, left, h * 0.66)
    spaced(event.month, h * 0.84, unit * 0.72, left, w * 0.3)
    const end = title(w * 0.67, h * 0.36, w * 0.58, unit * 1.2, 3, 'middle')
    spaced(event.place, end + unit * 0.8, unit * 0.4, w * 0.67, w * 0.58)
  }
  return texture(el)
}

/** A row of people from behind: heads, shoulders and some arms in the air. Drawn once, tiled sideways. */
export function crowdTexture(seed: number) {
  const { el, c } = canvas(1024, 512)
  let s = seed
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647
  c.fillStyle = '#000'
  c.strokeStyle = '#000'
  c.lineCap = 'round'
  c.lineJoin = 'round'
  for (let i = 0; i < 13; i++) {
    const x = (i + 0.5) * (1024 / 13) + (random() - 0.5) * 30
    const size = 27 + random() * 9
    const top = 215 + random() * 70
    // Drawn three times so people cut off at one side carry on at the other.
    const [lean, arms, reach, bend] = [(random() - 0.5) * 12, random(), 95 + random() * 80, random() * 34]
    for (const at of [x - 1024, x, x + 1024]) {
      c.beginPath()
      c.ellipse(at + lean, top, size * 0.78, size, lean * 0.02, 0, Math.PI * 2)
      c.fill()
      c.fillRect(at + lean - size * 0.36, top + size * 0.5, size * 0.72, size)
      c.beginPath()
      c.moveTo(at - size * 2.1, 512)
      c.bezierCurveTo(at - size * 2.1, top + size * 1.7, at - size * 1.5, top + size * 1.45, at - size * 0.3, top + size * 1.25)
      c.lineTo(at + size * 0.3, top + size * 1.25)
      c.bezierCurveTo(at + size * 1.5, top + size * 1.45, at + size * 2.1, top + size * 1.7, at + size * 2.1, 512)
      c.fill()
      for (const side of arms > 0.72 ? [-1, 1] : arms > 0.36 ? [arms > 0.54 ? 1 : -1] : []) {
        const shoulder = [at + side * size * 1.5, top + size * 1.9]
        const elbow = [at + side * (size * 1.75 + bend * 0.7), top + size * 0.2 - bend * 0.4]
        const hand = [at + side * (size * 1.25 + bend * 0.2), top - reach * 0.72]
        c.lineWidth = size * 0.62
        c.beginPath()
        c.moveTo(shoulder[0], shoulder[1])
        c.lineTo(elbow[0], elbow[1])
        c.stroke()
        c.lineWidth = size * 0.44
        c.lineTo(hand[0], hand[1])
        c.stroke()
        c.beginPath()
        c.ellipse(hand[0], hand[1] - size * 0.2, size * 0.32, size * 0.46, side * 0.25, 0, Math.PI * 2)
        c.fill()
        c.lineWidth = size * 0.15
        for (const finger of [-0.22, 0, 0.22]) {
          c.beginPath()
          c.moveTo(hand[0] + finger * size, hand[1] - size * 0.4)
          c.lineTo(hand[0] + finger * size * 1.9, hand[1] - size * 0.95)
          c.stroke()
        }
      }
    }
  }
  const t = texture(el)
  t.wrapS = THREE.RepeatWrapping
  return t
}

/** The DJ behind the decks, in silhouette. */
export function djTexture() {
  const { el, c } = canvas(1024, 512)
  c.fillStyle = '#000'
  c.strokeStyle = '#000'
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.fillRect(150, 330, 724, 182)
  // Decks and mixer.
  for (const x of [205, 660]) {
    c.fillRect(x, 306, 160, 26)
    c.fillRect(x + 18, 296, 90, 12)
  }
  c.fillRect(420, 298, 184, 34)
  // Speaker stacks.
  c.fillRect(0, 130, 118, 382)
  c.fillRect(906, 130, 118, 382)
  // Head, headphones, body, one hand on the deck and one in the air.
  c.beginPath()
  c.ellipse(512, 118, 33, 42, 0.12, 0, Math.PI * 2)
  c.fill()
  c.lineWidth = 11
  c.beginPath()
  c.arc(510, 112, 43, Math.PI * 0.98, Math.PI * 2.02)
  c.stroke()
  c.fillRect(461, 100, 17, 34)
  c.fillRect(544, 100, 17, 34)
  c.fillRect(496, 145, 32, 40)
  c.beginPath()
  c.moveTo(430, 310)
  c.bezierCurveTo(428, 220, 420, 182, 494, 172)
  c.lineTo(530, 172)
  c.bezierCurveTo(604, 182, 598, 220, 594, 310)
  c.fill()
  c.lineWidth = 31
  c.beginPath()
  c.moveTo(446, 206)
  c.lineTo(392, 268)
  c.lineTo(340, 300)
  c.stroke()
  c.lineWidth = 27
  c.beginPath()
  c.moveTo(580, 205)
  c.lineTo(652, 150)
  c.lineTo(640, 52)
  c.stroke()
  c.beginPath()
  c.ellipse(639, 32, 14, 22, 0, 0, Math.PI * 2)
  c.fill()
  return texture(el)
}

/** A tube-light sign. */
export function neonTexture(text: string) {
  const { el, c } = canvas(1024, 256)
  const f = fonts()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.font = `150px ${f.display}`
  c.shadowColor = '#ff2a22'
  c.strokeStyle = '#ff5a48'
  c.lineWidth = 7
  for (const blur of [60, 26]) {
    c.shadowBlur = blur
    c.strokeText(text, 512, 135, 960)
  }
  c.shadowBlur = 14
  c.fillStyle = 'rgba(255,90,70,0.55)'
  c.fillText(text, 512, 135, 960)
  c.strokeStyle = '#ffe9d8'
  c.lineWidth = 5
  c.strokeText(text, 512, 135, 960)
  return texture(el)
}

export function puffTexture() {
  const { el, c } = canvas(128, 128)
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.4, 'rgba(255,255,255,0.35)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
  return texture(el)
}
