import { billAmount, type BillLine } from '@/lib/damage/bill'

/** The bill as a picture the size of an Instagram story. */
export async function billImage(lines: BillLine[], total: number, when: string): Promise<File | null> {
  const el = document.createElement('canvas')
  el.width = 1080
  el.height = 1920
  const c = el.getContext('2d')
  if (!c) return null
  const root = getComputedStyle(document.documentElement)
  const display = root.getPropertyValue('--font-rye').trim() || 'serif'
  const mono = 'ui-monospace, Menlo, Consolas, "Courier New", monospace'
  const glow = c.createRadialGradient(540, 700, 0, 540, 700, 1300)
  glow.addColorStop(0, '#c3262a')
  glow.addColorStop(0.5, '#4a1013')
  glow.addColorStop(1, '#0d0909')
  c.fillStyle = glow
  c.fillRect(0, 0, 1080, 1920)
  c.translate(540, 960)
  c.rotate(-0.035)
  c.translate(-540, -960)

  const [left, right] = [170, 910]
  const top = 300
  const height = 800 + lines.length * 74
  c.shadowColor = 'rgba(0,0,0,0.6)'
  c.shadowBlur = 70
  c.shadowOffsetY = 30
  c.fillStyle = '#efe6d2'
  c.beginPath()
  c.moveTo(left - 60, top)
  for (let i = 0; i <= 28; i++) c.lineTo(left - 60 + (i * 860) / 28, top - (i % 2 ? 18 : 0))
  for (let i = 28; i >= 0; i--) c.lineTo(left - 60 + (i * 860) / 28, top + height + (i % 2 ? 18 : 0))
  c.fill()
  c.shadowColor = 'transparent'

  c.fillStyle = '#1c0f0d'
  c.textAlign = 'center'
  c.font = `92px ${display}`
  c.fillText('The Cirque', 540, top + 135)
  c.font = `34px ${mono}`
  c.fillText('WHISTLER, BC', 540, top + 195)
  c.fillText(when, 540, top + 245)
  let y = top + 340
  const rule = () => {
    c.setLineDash([12, 10])
    c.lineWidth = 3
    c.strokeStyle = '#1c0f0d'
    c.beginPath()
    c.moveTo(left, y - 50)
    c.lineTo(right, y - 50)
    c.stroke()
  }
  rule()
  y += 20
  for (const l of lines) {
    c.textAlign = 'left'
    c.fillText(l.label, left, y, 560)
    c.textAlign = 'right'
    c.fillText(billAmount(l.amount), right, y)
    y += 74
  }
  y += 20
  rule()
  y += 55
  c.textAlign = 'left'
  c.font = `52px ${display}`
  c.fillText('The damage', left, y)
  c.textAlign = 'right'
  c.font = `78px ${display}`
  c.fillText(billAmount(total), right, y + 6)
  c.save()
  c.translate(540, y + 160)
  c.rotate(-0.07)
  c.strokeStyle = c.fillStyle = '#9e1b1f'
  c.setLineDash([])
  c.lineWidth = 7
  c.strokeRect(-260, -58, 520, 104)
  c.textAlign = 'center'
  c.font = `54px ${display}`
  c.fillText('On the house', 0, 14)
  c.restore()
  c.textAlign = 'center'
  c.fillStyle = '#e2d6bf'
  c.font = `46px ${display}`
  c.fillText('Beat my bill at cirquewhis.com', 540, top + height + 130)
  const blob = await new Promise<Blob | null>((done) => el.toBlob(done, 'image/png'))
  return blob && new File([blob], 'the-cirque-bill.png', { type: 'image/png' })
}
