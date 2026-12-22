import Link from 'next/link'

import type { RelatedPage } from '@/lib/admin/contacts'

/** Links to the venues, DJs and team members a contact belongs to. */
export function RelatedPages({ pages }: { pages: RelatedPage[] }) {
  return (
    <ul className="cirque-related">
      {pages.map((p) => (
        <li key={p.key}>
          <Link href={p.href}>{p.name}</Link> <span className="cirque-muted">{p.kind}</span>
        </li>
      ))}
    </ul>
  )
}
