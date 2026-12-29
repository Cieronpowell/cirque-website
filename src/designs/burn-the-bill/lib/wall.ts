/**
 * Where the visitor is on the wall. Each sheet but the last takes `PER_SHEET` screens of scrolling:
 * the first part holds the poster still so it can be read, the rest burns it away from the bottom.
 */
export const PER_SHEET = 1.25
const HOLD = 0.28

export const wallHeight = (sheets: number) => (sheets - 1) * PER_SHEET + 1

export function wallPosition(scrolled: number, screen: number, sheets: number) {
  const last = sheets - 1
  const at = Math.min(Math.max(scrolled / (screen * PER_SHEET || 1), 0), last)
  const index = Math.min(Math.floor(at), last)
  const into = index === last ? 0 : at - index
  return { index, burn: Math.max(0, (into - HOLD) / (1 - HOLD)) }
}

/** How far down the page a sheet starts, measured from the top of the wall. */
export const sheetTop = (index: number, screen: number) => Math.ceil(index * screen * PER_SHEET)
