'use client'

import { useFormFields } from '@payloadcms/ui'
import Link from 'next/link'

/** A button from a problem to the order or event it is about. */
export function AlertLink() {
  const link = useFormFields(([fields]) => fields.link?.value as string | undefined)
  if (!link?.startsWith('/admin/')) return null
  return (
    <p style={{ marginBottom: 24 }}>
      <Link href={link} className="cirque-button">
        Go to it
      </Link>
    </p>
  )
}
