import { SHOT_HEIGHT, SHOT_WIDTH } from './rules'

/** Makes a phone photo look like it came out of a cheap camera with a cheap flash. Runs in the browser. */

/** A small fast random generator (mulberry32), so a photo's grain can be tested. */
function random(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Tone curve for one colour: how much blacks lift, where whites end, and how hard the contrast is. */
function curve(lift: number, top: number, gamma: number) {
  return Float32Array.from({ length: 256 }, (_, i) => {
    const x = (i / 255) ** gamma
    const s = x * x * (3 - 2 * x)
    return lift + (0.45 * x + 0.55 * s) * (top - lift)
  })
}
// Green in the shadows and warm in the highlights, like drugstore film pushed too far.
const RED = curve(14, 255, 0.82)
const GREEN = curve(20, 244, 0.88)
const BLUE = curve(24, 214, 0.98)

/** Changes the pixels in place: colour, flash falloff, dark corners and grain. */
export function filmLook(px: Uint8ClampedArray, width: number, height: number, seed: number) {
  const next = random(seed)
  // Grain in 2-pixel clumps: finer than that disappears when a phone shows the photo.
  const cols = Math.ceil(width / 2)
  const grain = Float32Array.from({ length: cols * Math.ceil(height / 2) }, () => (next() + next() - 1) * 26)
  const [cx, cy] = [width / 2, height * 0.46]
  const far = cx * cx + cy * cy
  for (let y = 0, i = 0; y < height; y++) {
    const dy = (y - cy) * (y - cy)
    for (let x = 0; x < width; x++, i += 4) {
      const d = ((x - cx) * (x - cx) + dy) / far
      const light = 1.16 - 0.62 * d
      const r = RED[Math.min(255, px[i] * light) | 0]
      const g = GREEN[Math.min(255, px[i + 1] * light) | 0]
      const b = BLUE[Math.min(255, px[i + 2] * light) | 0]
      const grey = 0.3 * r + 0.59 * g + 0.11 * b
      // Grain shows most in the mid tones.
      const n = grain[(y >> 1) * cols + (x >> 1)] * (1 - Math.abs(grey - 118) / 190)
      px[i] = grey + (r - grey) * 1.18 + n
      px[i + 1] = grey + (g - grey) * 1.18 + n
      px[i + 2] = grey + (b - grey) * 1.18 + n
    }
  }
}

/** Which bars of a seven-segment digit are lit: top, top right, bottom right, bottom, bottom left, top left, middle. */
const DIGITS: Record<string, string> = {
  '0': '1111110', '1': '0110000', '2': '1101101', '3': '1111001', '4': '0110011',
  '5': '1011011', '6': '1011111', '7': '1110000', '8': '1111111', '9': '1111011',
}
const BARS = [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 1, 2], [0, 2, 1, 2], [0, 1, 0, 2], [0, 0, 0, 1], [0, 1, 1, 1]]

/** The orange date in the corner. */
function drawStamp(c: CanvasRenderingContext2D, text: string, right: number, bottom: number) {
  const [w, h] = [20, 19]
  const advance = (ch: string) => (DIGITS[ch] ? w + 13 : 16)
  let x = right - [...text].reduce((sum, ch) => sum + advance(ch), 0)
  c.save()
  c.lineCap = 'round'
  c.lineWidth = 5
  c.strokeStyle = '#ffb14a'
  c.shadowColor = '#ff5a00'
  c.shadowBlur = 14
  c.beginPath()
  for (const ch of text) {
    if (DIGITS[ch]) {
      BARS.forEach(([x1, y1, x2, y2], i) => {
        if (DIGITS[ch][i] === '0') return
        c.moveTo(x + x1 * w, bottom - 2 * h + y1 * h)
        c.lineTo(x + x2 * w, bottom - 2 * h + y2 * h)
      })
    } else if (ch === "'") {
      c.moveTo(x + 4, bottom - 2 * h)
      c.lineTo(x + 2, bottom - 2 * h + 9)
    }
    x += advance(ch)
  }
  c.stroke()
  c.restore()
}

/** Light getting in through the cardboard, on about one photo in three. */
function drawLeak(c: CanvasRenderingContext2D, seed: number) {
  if (seed % 3) return
  const next = random(seed)
  const x = next() < 0.5 ? 0 : SHOT_WIDTH
  const y = SHOT_HEIGHT * (0.15 + 0.6 * next())
  const leak = c.createRadialGradient(x, y, 0, x, y, 420 + 260 * next())
  leak.addColorStop(0, 'rgba(255,120,40,0.75)')
  leak.addColorStop(0.45, 'rgba(230,50,30,0.32)')
  leak.addColorStop(1, 'rgba(200,20,20,0)')
  c.save()
  c.globalCompositeOperation = 'screen'
  c.fillStyle = leak
  c.fillRect(0, 0, SHOT_WIDTH, SHOT_HEIGHT)
  c.restore()
}

/** Crops whatever the camera sees to the shape of a print, and gives it the look. */
export async function takeShot(source: CanvasImageSource, width: number, height: number, stamp: string, seed: number): Promise<Blob | null> {
  const el = document.createElement('canvas')
  el.width = SHOT_WIDTH
  el.height = SHOT_HEIGHT
  const c = el.getContext('2d', { willReadFrequently: true })
  if (!c || !width || !height) return null
  const scale = Math.max(SHOT_WIDTH / width, SHOT_HEIGHT / height)
  c.drawImage(source, (SHOT_WIDTH - width * scale) / 2, (SHOT_HEIGHT - height * scale) / 2, width * scale, height * scale)
  const image = c.getImageData(0, 0, SHOT_WIDTH, SHOT_HEIGHT)
  filmLook(image.data, SHOT_WIDTH, SHOT_HEIGHT, seed)
  c.putImageData(image, 0, 0)
  drawLeak(c, seed)
  drawStamp(c, stamp, SHOT_WIDTH - 60, SHOT_HEIGHT - 62)
  return new Promise((done) => el.toBlob(done, 'image/jpeg', 0.78))
}
