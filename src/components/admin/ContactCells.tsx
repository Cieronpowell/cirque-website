'use client'

import type { DefaultCellComponentProps } from 'payload'

import { telHref } from '@/lib/admin/contactDetails'

type CellProps = Pick<DefaultCellComponentProps, 'cellData'>

const None = () => <span className="cirque-muted">–</span>

/** Contacts table cells: tap a number to call, tap an email to write. */
export function PhoneCell({ cellData }: CellProps) {
  if (!cellData) return <None />
  const href = telHref(String(cellData))
  return href ? <a href={href}>{String(cellData)}</a> : <span>{String(cellData)}</span>
}

export function EmailCell({ cellData }: CellProps) {
  return cellData ? <a href={`mailto:${String(cellData)}`}>{String(cellData)}</a> : <None />
}
