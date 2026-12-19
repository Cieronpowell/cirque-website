import { RichText as LexicalRichText } from '@payloadcms/richtext-lexical/react'
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'

export function RichText({ data }: { data: unknown }) {
  if (!data) return null
  return (
    <LexicalRichText
      data={data as SerializedEditorState}
      className="space-y-4 leading-relaxed [&_a]:text-circus [&_a]:underline [&_h2]:font-display [&_h2]:text-3xl [&_h3]:font-display [&_h3]:text-2xl [&_ul]:list-disc [&_ul]:pl-6"
    />
  )
}
