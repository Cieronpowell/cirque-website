import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'

const block = { version: 1, direction: 'ltr', format: '', indent: 0 }
const text = (value: string) => ({ type: 'text', version: 1, text: value, detail: 0, format: 0, mode: 'normal', style: '' })

/** Text with `[label](https://...)` links in it. Links are version 2 because the editor then gives them an id itself. */
function inline(value: string) {
  return value.split(/(\[[^\]]+\]\([^)]+\))/).filter(Boolean).map((part) => {
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part)
    if (!link) return text(part)
    return { ...block, type: 'link', version: 2, fields: { linkType: 'custom', newTab: false, url: link[2] }, children: [text(link[1])] }
  })
}

/**
 * Builds rich text the admin's editor can open from simple markup: blank lines between blocks,
 * `## ` for a heading, and `- ` for each line of a list.
 */
export function toRichText(source: string): SerializedEditorState {
  const children = source.trim().split(/\n\s*\n/).map((part) => {
    if (part.startsWith('## ')) return { ...block, type: 'heading', tag: 'h2', children: inline(part.slice(3)) }
    if (part.startsWith('- ')) {
      const items = part.split('\n').map((line, i) => ({ ...block, type: 'listitem', value: i + 1, children: inline(line.replace(/^- /, '')) }))
      return { ...block, type: 'list', listType: 'bullet', tag: 'ul', start: 1, children: items }
    }
    return { ...block, type: 'paragraph', textFormat: 0, children: inline(part.replace(/\n/g, ' ')) }
  })
  return { root: { ...block, type: 'root', children } } as unknown as SerializedEditorState
}
