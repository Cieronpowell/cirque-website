import { Josefin_Sans, Rye } from 'next/font/google'

// The site's fonts, for the admin too. Payload's own layout file is generated, so the fonts are
// loaded here and handed to the admin through CSS variables.
const rye = Rye({ weight: '400', subsets: ['latin'], display: 'swap' })
const josefin = Josefin_Sans({ weight: ['400', '600', '700'], subsets: ['latin'], display: 'swap' })

export const adminFontCss = () =>
  `:root{--font-body:${josefin.style.fontFamily},system-ui,-apple-system,'Segoe UI',sans-serif;` +
  `--cirque-display:${rye.style.fontFamily},Georgia,serif}`

/** Mounted once in the admin menu (beforeNavLinks), which every admin page renders. */
export function AdminFonts() {
  return <style>{adminFontCss()}</style>
}
