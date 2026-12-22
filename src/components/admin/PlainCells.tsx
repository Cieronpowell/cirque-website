'use client'

import type { DefaultCellComponentProps } from 'payload'

import { formatPrice } from '@/lib/format'

type CellProps = Pick<DefaultCellComponentProps, 'cellData'>

/** List cells in plain words. Payload would show 21.5, "true" and ["House","Techno"]. */
export function MoneyCell({ cellData }: CellProps) {
  return <span>{formatPrice(cellData as number | null | undefined) ?? '–'}</span>
}

export function YesNoCell({ cellData }: CellProps) {
  return cellData ? <span>Yes</span> : <span className="cirque-muted">No</span>
}

export function ListCell({ cellData }: CellProps) {
  return Array.isArray(cellData) && cellData.length ? <span>{cellData.join(', ')}</span> : <span className="cirque-muted">–</span>
}

/** A promo code's amount is a percent or dollars, depending on its type. */
export function PromoAmountCell({ cellData, rowData }: Pick<DefaultCellComponentProps, 'cellData' | 'rowData'>) {
  if (cellData == null) return <span className="cirque-muted">–</span>
  return <span>{rowData?.discountType === 'percent' ? `${String(cellData)}%` : formatPrice(Number(cellData))}</span>
}

/** Blank and 0 both mean no limit. */
export function PromoUsesCell({ cellData }: CellProps) {
  return cellData ? <span>{String(cellData)}</span> : <span className="cirque-muted">Unlimited</span>
}
