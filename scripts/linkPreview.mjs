#!/usr/bin/env node
/**
 * Draws public/link-preview.jpg, the picture shown when a page without its own poster or photo is
 * shared. Only needed when the look changes. Rename the file (and DEFAULT_IMAGE in
 * src/lib/linkPreview.ts) when it does, because WhatsApp and Instagram remember pictures by address.
 *
 * Usage: node scripts/linkPreview.mjs
 */
import { chromium } from '@playwright/test'

const css = await (await fetch('https://fonts.googleapis.com/css2?family=Rye&family=Josefin+Sans:wght@600')).text()
const fonts = {}
for (const [, family, url] of css.matchAll(/font-family: '([^']+)'[^}]*?url\((https:[^)]+)\)/g)) {
  fonts[family] = Buffer.from(await (await fetch(url)).arrayBuffer()).toString('base64')
}
const faces = Object.entries(fonts).map(([family, data]) => `@font-face{font-family:'${family}';src:url(data:font/ttf;base64,${data})}`)

// Same spokes as src/components/Starburst.tsx, and the homepage's curtains and bulb-lit sign.
const spokes = 'M50 2V98M2 50H98M16 16L84 84M84 16L16 84M31 5L69 95M69 5L31 95M5 31L95 69M5 69L95 31'
const burst = (x, y) => `<svg viewBox="0 0 100 100" style="left:${x}px;top:${y}px"><path d="${spokes}" stroke="#9e1b1f" stroke-width="3"/></svg>`
const bulbs = (edge) => `<div class="bulbs" style="${edge}:-10px">${'<i></i>'.repeat(18)}</div>`

const html = `<style>${faces.join('')}
  body{margin:0;width:1200px;height:630px;position:relative;overflow:hidden;color:#e2d6bf;text-align:center;
    background:radial-gradient(ellipse at 50% 45%,#5a1418 0%,#22090b 50%,#0d0909 85%)}
  .curtain{position:absolute;top:0;width:190px;height:630px;opacity:.9;background:repeating-linear-gradient(90deg,#3b0c0f 0 18px,#6e1418 18px 28px,#2a0a0c 28px 44px)}
  svg{position:absolute;width:110px;opacity:.8}
  .sign{position:absolute;left:200px;top:115px;width:796px;height:396px;border:2px solid #6e1418;background:rgb(13 9 9/.6)}
  .bulbs{position:absolute;left:12px;right:12px;display:flex;justify-content:space-between}
  i{width:18px;height:18px;border-radius:50%;background:#f2d38a;box-shadow:0 0 14px 3px rgb(242 190 90/.8)}
  p{margin:0;font:600 26px 'Josefin Sans';letter-spacing:.22em;text-transform:uppercase;color:#c9bba0}
  h1{margin:0;font:400 190px/1 Rye;text-shadow:0 6px 0 #4a1013} h1 small{display:block;font-size:80px}
</style>
<div class="curtain" style="left:0;clip-path:polygon(0 0,100% 0,60% 100%,0 100%)"></div>
<div class="curtain" style="right:0;clip-path:polygon(0 0,100% 0,100% 100%,40% 100%)"></div>
${burst(145, 480)}${burst(945, 40)}
<div class="sign">${bulbs('top')}${bulbs('bottom')}<h1 style="margin-top:30px"><small>The</small>Cirque</h1><p style="margin-top:28px">Whistler, BC</p></div>`

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.setContent(html)
await page.evaluate(() => document.fonts.ready)
await page.screenshot({ path: 'public/link-preview.jpg', type: 'jpeg', quality: 88 })
await browser.close()
