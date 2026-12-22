'use client'

import type { DefaultCellComponentProps } from 'payload'

import { partySize } from '@/lib/ticketing/guestList'

export function GuestPlusCell({ cellData }: Pick<DefaultCellComponentProps, 'cellData'>) {
  return cellData ? <span>+{String(cellData)}</span> : <span className="cirque-muted">Just them</span>
}

export function GuestArrivedCell({ cellData, rowData }: Pick<DefaultCellComponentProps, 'cellData' | 'rowData'>) {
  const arrived = Number(cellData ?? 0)
  if (!arrived) return <span className="cirque-muted">Not yet</span>
  const size = partySize({ plusOnes: rowData?.plusOnes as number | null | undefined })
  return <span className="cirque-chip cirque-chip--listed">{size > 1 ? `${arrived} of ${size} in` : 'In'}</span>
}

/** Blank when there's no note, where Payload would show "<No Note>". */
export function GuestNoteCell({ cellData }: Pick<DefaultCellComponentProps, 'cellData'>) {
  return <span>{cellData ? String(cellData) : ''}</span>
}
