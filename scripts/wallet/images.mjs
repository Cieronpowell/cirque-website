#!/usr/bin/env node
/**
 * Draws the Apple Wallet pass images (the site's starburst and "The Cirque" in Rye) and writes them to
 * src/lib/wallet/images.ts. Only needed when the look changes. Workers have no file system to read
 * images from, so they are kept in code.
 *
 * Usage: node scripts/wallet/images.mjs <folder for .png copies to look at>
 */
import { writeFileSync } from 'node:fs'
import path from 'node:path'

import { chromium } from '@playwright/test'

const outDir = process.argv[2]
const css = await (await fetch('https://fonts.googleapis.com/css2?family=Rye&text=The%20Cirque')).text()
const font = Buffer.from(await (await fetch(/url\((https:[^)]+)\)/.exec(css)[1])).arrayBuffer()).toString('base64')

// Same spokes as src/components/Starburst.tsx.
const spokes = ['M50 2V98', 'M2 50H98', 'M16 16L84 84', 'M84 16L16 84', 'M31 5L69 95', 'M69 5L31 95', 'M5 31L95 69', 'M5 69L95 31']
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="29" height="29" style="background:#2a0a0c;display:block">
  <g stroke="#9e1b1f" stroke-width="3" transform="translate(7 7) scale(.86)"><path d="${spokes.join('')}"/></g>
  <text x="50" y="68" text-anchor="middle" font-family="Rye" font-size="54" fill="#e2d6bf" stroke="#2a0a0c" stroke-width="6" paint-order="stroke">C</text></svg>`
const logo = `<div style="font:24px/40px Rye;color:#e2d6bf;height:40px;width:max-content;padding:0 2px">The Cirque</div>`

const browser = await chromium.launch()
const images = {}
for (const [name, html] of [['icon', icon], ['logo', logo]]) {
  for (const scale of [1, 2, 3]) {
    const page = await browser.newPage({ deviceScaleFactor: scale })
    await page.setContent(
      `<style>@font-face{font-family:Rye;src:url(data:font/woff2;base64,${font})}body{margin:0}</style><div id="x" style="width:max-content">${html}</div>`,
    )
    await page.evaluate(() => document.fonts.load('24px Rye', 'The Cirque'))
    const png = await page.locator('#x').screenshot({ omitBackground: true })
    const file = `${name}${scale > 1 ? `@${scale}x` : ''}.png`
    images[file] = png.toString('base64')
    if (outDir) writeFileSync(path.join(outDir, file), png)
    await page.close()
  }
}
await browser.close()

writeFileSync(
  'src/lib/wallet/images.ts',
  `// Made by scripts/wallet/images.mjs. Don't edit by hand.
const PNGS: Record<string, string> = ${JSON.stringify(images, null, 2)}

/** The images every pass carries, by file name. */
export function passImages(): Record<string, Uint8Array> {
  return Object.fromEntries(
    Object.entries(PNGS).map(([name, b64]) => [name, Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]),
  )
}
`,
)
