'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'

import { CONTACT_KINDS } from '@/lib/admin/contactDetails'

const PARAM = 'where[or][0][and][0][kind][equals]'
const LIST = '/admin/collections/contacts'

/** One-tap filters above the contacts table: All, Venues, DJs, Suppliers... */
export function ContactKinds() {
  const current = useSearchParams()?.get(PARAM) ?? null
  const items = [{ value: null, plural: 'All' }, ...CONTACT_KINDS]
  return (
    <nav className="cirque-kinds" aria-label="Contact types">
      {items.map(({ value, plural }) => (
        <Link
          key={plural}
          href={value ? `${LIST}?${new URLSearchParams({ [PARAM]: value })}` : LIST}
          className="cirque-kinds__link"
          aria-current={current === value ? 'true' : undefined}
        >
          {plural}
        </Link>
      ))}
    </nav>
  )
}
