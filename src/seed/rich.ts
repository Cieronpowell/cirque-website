/** Builds a Lexical rich text value from plain paragraphs, for seeding. */
const para = (text: string) => ({
  type: 'paragraph',
  version: 1,
  children: [{ type: 'text', text, version: 1, detail: 0, format: 0, mode: 'normal', style: '' }],
  direction: 'ltr' as const,
  format: '' as const,
  indent: 0,
  textFormat: 0,
})

export const rich = (...paragraphs: string[]) => ({
  root: {
    type: 'root',
    version: 1,
    children: paragraphs.map(para),
    direction: 'ltr' as const,
    format: '' as const,
    indent: 0,
  },
})
