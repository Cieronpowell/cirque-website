'use client'

import type { DefaultCellComponentProps } from 'payload'

import { formatPrice } from '@/lib/format'

type CellProps = Pick<DefaultCellComponentProps, 'cellData'>

/** Ticket tier table cells: what the team would say, instead of raw numbers and "true". */
export function TierPriceCell({ cellData }: CellProps) {
  return <span>{formatPrice(cellData as number | null | undefined) ?? '–'}</span>
}

export function TierLimitCell({ cellData }: CellProps) {
  return cellData == null ? <span className="cirque-muted">No limit</span> : <span>{String(cellData)}</span>
}

/** Only says whether fans can see the tier; "on sale" also depends on dates and what's left. */
export function TierActiveCell({ cellData }: CellProps) {
  return cellData ? (
    <span className="cirque-chip cirque-chip--listed">Active</span>
  ) : (
    <span className="cirque-chip">Hidden</span>
  )
}
