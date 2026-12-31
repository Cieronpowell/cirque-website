import { acrobat, crewNames, layoutPyramid, OUTLINE } from '@/lib/crews/pyramid'

export type Story = { crew: string; heads: Array<string | null>; event: string; when: string; where: string }

const W = 1080
const H = 1920

/** Breaks text into lines that fit, shrinking it until there are at most `maxLines`. */
function fitText(c: CanvasRenderingContext2D, text: string, font: string, size: number, maxLines: number, width = 940) {
  for (; ; size -= 6) {
    c.font = `${size}px ${font}`
    const lines: string[] = []
    for (const word of text.split(' ')) {
      const longer = lines.length ? `${lines.at(-1)} ${word}` : word
      if (lines.length && c.measureText(longer).width <= width) lines[lines.length - 1] = longer
      else lines.push(word)
    }
    if (size <= 40 || (lines.length <= maxLines && lines.every((l) => c.measureText(l).width <= width))) return { lines, size }
  }
}

/** Draws the crew's pyramid as a picture the size of an Instagram story. */
export async function storyPicture({ crew, heads, event, when, where }: Story): Promise<File | null> {
  const el = document.createElement('canvas')
  el.width = W
  el.height = H
  const c = el.getContext('2d')
  if (!c) return null
  const root = getComputedStyle(document.documentElement)
  const display = root.getPropertyValue('--font-rye').trim() || 'serif'
  const sans = root.getPropertyValue('--font-josefin').trim() || 'sans-serif'
  await document.fonts?.ready

  const floor = 1470
  const glow = c.createRadialGradient(W / 2, 1000, 0, W / 2, 1000, 1200)
  glow.addColorStop(0, '#8c181c')
  glow.addColorStop(0.55, '#3a0c0f')
  glow.addColorStop(1, '#0d0909')
  c.fillStyle = glow
  c.fillRect(0, 0, W, H)
  // Poster rays behind the pyramid.
  c.fillStyle = 'rgba(226,214,191,0.055)'
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12
    c.beginPath()
    c.moveTo(W / 2, 1050)
    c.arc(W / 2, 1050, 1700, a, a + Math.PI / 24)
    c.fill()
  }

  c.textAlign = 'center'
  c.fillStyle = '#e2d6bf'
  const name = fitText(c, crew, display, 128, 2)
  let y = 300
  for (const line of name.lines) {
    c.fillText(line, W / 2, y)
    y += name.size * 1.08
  }
  const tracked = (text: string, at: number, size: number, colour: string) => {
    c.fillStyle = colour
    c.font = `700 ${size}px ${sans}`
    c.letterSpacing = '7px'
    c.fillText(text.toUpperCase(), W / 2, at, 960)
    c.letterSpacing = '0px'
  }
  const p = layoutPyramid(heads.length)
  tracked(`${heads.length} in · ${p.empty ? 'room on top' : 'full pyramid'}`, y, 36, '#f2d38a')

  const top = y + 60
  const scale = Math.min(860 / p.width, (floor - top) / p.height, 4.2)
  c.fillStyle = '#6e1418'
  c.beginPath()
  c.ellipse(W / 2, floor + 14, (p.width * scale) / 2 + 40, 34, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = '#9e1b1f'
  c.beginPath()
  c.ellipse(W / 2, floor, (p.width * scale) / 2 + 40, 30, 0, 0, Math.PI * 2)
  c.fill()
  c.lineCap = c.lineJoin = 'round'
  for (const { x, y: up, index, free } of p.spots) {
    c.save()
    c.translate(W / 2 + (x - p.width / 2) * scale, floor + up * scale)
    c.scale(scale, scale)
    if (index === null) {
      c.setLineDash([4, 4])
      c.lineWidth = 1.6
      c.strokeStyle = 'rgba(226,214,191,0.55)'
      c.stroke(new Path2D(OUTLINE))
    } else {
      for (const s of acrobat(index, free)) {
        const path = new Path2D(s.d)
        if (s.fill) {
          c.fillStyle = s.fill
          c.fill(path)
        }
        if (s.stroke) {
          c.strokeStyle = s.stroke
          c.lineWidth = s.width ?? 1
          c.stroke(path)
        }
      }
    }
    c.restore()
  }

  const names = crewNames(heads, 5)
  if (names) {
    c.fillStyle = '#c9bba0'
    c.font = `38px ${sans}`
    c.fillText(names, W / 2, floor + 96, 940)
  }
  c.fillStyle = '#e2d6bf'
  const title = fitText(c, event, display, 76, 2)
  y = 1660
  for (const line of title.lines) {
    c.fillText(line, W / 2, y)
    y += title.size * 1.05
  }
  tracked([when, where].filter(Boolean).join(' · '), y, 32, '#e2d6bf')

  const blob = await new Promise<Blob | null>((done) => el.toBlob(done, 'image/png'))
  return blob && new File([blob], 'our-crew.png', { type: 'image/png' })
}
