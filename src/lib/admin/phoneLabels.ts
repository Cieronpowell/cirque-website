import { toWords, type FlattenedField, type SanitizedCollectionConfig } from 'payload'

type Labelled = Pick<SanitizedCollectionConfig, 'slug' | 'flattenedFields'>

/** Plain-text label of a field. Labels Payload translates or draws itself fall back to its name. */
function labelOf(field: FlattenedField): string {
  const label = 'label' in field ? field.label : undefined
  return typeof label === 'string' ? label : toWords(field.name)
}

/** Every column a list can show, as [Payload's cell class, label]. Group fields are `group-field`. */
export function columnLabels(fields: FlattenedField[], prefix = ''): [string, string][] {
  return fields.flatMap((f): [string, string][] => {
    // The status column's field is `_status`, which Payload labels Status.
    const own: [string, string] = [`cell-${prefix}${f.name}`, f.name === '_status' ? 'Status' : labelOf(f)]
    return f.type === 'group' ? [own, ...columnLabels(f.flattenedFields, `${prefix}${f.name}-`)] : [own]
  })
}

/** Quotes text for CSS `content`, and keeps it from closing the <style> tag it sits in. */
const cssString = (s: string) => `"${s.replace(/["\\<>\n\r]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `)}"`

/**
 * On phones each list row becomes a card, so its column heading is out of sight. This CSS puts the
 * heading in front of each value. phone.scss does the rest of the layout and the breakpoint.
 */
export function phoneLabelCss({ slug, flattenedFields }: Labelled): string {
  return columnLabels(flattenedFields)
    .map(([cell, label]) => `.collection-list--${slug} .${cell}{--phone-label:${cssString(label)}}`)
    .join('')
}
