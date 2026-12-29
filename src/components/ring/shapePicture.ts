import { settledGrains, type Figure } from '@/lib/ring/figure'

/** A figure as a tall picture, sized for an Instagram story. */
export function shapePicture(figure: Figure): Promise<Blob | null> {
  const w = 1080
  const h = 1920
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  if (!g) return Promise.resolve(null)
  g.fillStyle = '#0d0909'
  g.fillRect(0, 0, w, h)
  const glow = g.createRadialGradient(w / 2, 860, 0, w / 2, 860, 900)
  glow.addColorStop(0, '#5a1014')
  glow.addColorStop(1, 'rgb(13 9 9 / 0)')
  g.fillStyle = glow
  g.fillRect(0, 0, w, h)
  settledGrains(figure, 70_000).forEach(([x, y], i) => {
    g.fillStyle = i % 4 ? '#e2d6bf' : '#e5383b'
    g.fillRect(w / 2 + x * 470, 860 + y * 470, 2.2, 2.2)
  })
  g.fillStyle = '#f2d38a'
  for (let i = 0; i < 64; i++) {
    const t = (i / 64) * Math.PI * 2
    g.beginPath()
    g.arc(w / 2 + Math.cos(t) * 503, 860 + Math.sin(t) * 503, i % 16 ? 4 : 8, 0, 7)
    g.fill()
  }
  const font = getComputedStyle(document.documentElement).getPropertyValue('--font-rye') || 'serif'
  g.textAlign = 'center'
  g.fillStyle = '#e2d6bf'
  g.font = `120px ${font}`
  g.fillText('The Cirque', w / 2, 1620)
  return new Promise((done) => c.toBlob(done, 'image/png'))
}
