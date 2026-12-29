import letters from './letters.json'

/**
 * Where everything stands in the room, in metres-ish units. The wall's front is z = 0, the floor is
 * y = 0 and the viewer is at +z. Phones get a tall sign on two rows; wide screens get one row.
 */
export type Char = keyof typeof letters
export type PlacedLetter = { char: Char; x: number; y: number; scaleX: number; scaleY: number }
export type Box = { x: number; y: number; width: number; height: number }
export type Layout = {
  tall: boolean
  /** How much of the wall the camera sees. */
  view: { width: number; height: number; centreY: number }
  sign: PlacedLetter[]
  cases: Box[]
  bricks: Box[]
  ball: { x: number; y: number; z: number; radius: number }
}

export const SIGN_DEPTH = 0.75
export const BRICK_DEPTH = 0.8
const LETTER_GAP = 0.06

/** Stretches a word to fill `width`, so rows of different letters line up like wood type on a poster. */
export function setRow(word: string, width: number, baseline: number, height: number): PlacedLetter[] {
  const chars = [...word] as Char[]
  const natural = chars.reduce((sum, c) => sum + letters[c].width, 0) + LETTER_GAP * (chars.length - 1)
  const scaleX = width / natural
  let x = -width / 2
  return chars.map((char) => {
    const placed = { char, x, y: baseline, scaleX, scaleY: height }
    x += (letters[char].width + LETTER_GAP) * scaleX
    return placed
  })
}

function brickWall(width: number, bottom: number, top: number, brick: { width: number; height: number }): Box[] {
  const bricks: Box[] = []
  const across = Math.ceil(width / brick.width) + 1
  for (let row = 0; bottom + row * brick.height < top; row++) {
    for (let i = 0; i < across; i++) {
      const x = (i - (across - 1) / 2 + (row % 2 ? 0.25 : -0.25)) * brick.width
      bricks.push({ x, y: bottom + (row + 0.5) * brick.height, width: brick.width, height: brick.height })
    }
  }
  return bricks
}

export function layoutFor(aspect: number, caseCount: number): Layout {
  const tall = aspect < 0.9
  const count = Math.min(3, Math.max(0, caseCount))
  if (tall) {
    const height = Math.max(8.6 / aspect, 15.5)
    const width = height * aspect
    // Short phones have less room, so the sign shrinks to fit between the header and the ball.
    const top = height - 1.6 - 2.2
    const signBottom = 4.5
    const room = top - signBottom
    const row = (room - 1.2 - 0.7) / 2
    const caseGap = 0.45
    const caseHeight = Math.min(4.1, (top - 3.6 - caseGap * 2) / 3)
    return {
      tall,
      view: { width, height, centreY: height / 2 - 1.6 },
      sign: [
        ...setRow('QUE', 7.7, signBottom, row),
        ...setRow('CIR', 7.7, signBottom + row + 0.4, row),
        ...setRow('THE', 3.2, signBottom + row * 2 + 0.7, 1.2),
      ],
      cases: Array.from({ length: count }, (_, i) => ({ x: 0, y: top - caseHeight / 2 - i * (caseHeight + caseGap), width: 7.5, height: caseHeight })),
      bricks: brickWall(width * 1.2, 0, height * 1.12, { width: 1.62, height: 0.74 }),
      ball: { x: 0, y: 2.2, z: 3.4, radius: 1.3 },
    }
  }
  const height = Math.max(12.4, 19.5 / aspect)
  const width = height * aspect
  const spread = Math.min(17.5, width - 2.5)
  const top = height - 1.3 - 1.4
  const row = top - 3.9 - 1.45
  const caseWidth = (spread - 1.6) / 3
  return {
    tall,
    view: { width, height, centreY: height / 2 - 1.3 },
    sign: [...setRow('CIRQUE', spread, 3.9, row), ...setRow('THE', 3.4, 3.9 + row + 0.3, 1.15)],
    cases: Array.from({ length: count }, (_, i) => ({
      x: (i - (count - 1) / 2) * (caseWidth + 0.8),
      y: 3.6 + (top - 3.6) / 2,
      width: caseWidth,
      height: top - 3.6,
    })),
    bricks: brickWall(width * 1.2, 0, height * 1.12, { width: 1.95, height: 0.88 }),
    ball: { x: 0, y: 1.95, z: 3.2, radius: 1.2 },
  }
}
