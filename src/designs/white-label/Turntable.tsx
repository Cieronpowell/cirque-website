'use client'

import { Archivo } from 'next/font/google'
import type { ComponentProps } from 'react'

import { Record } from './Record'
import './white-label.css'

export { RewindButton } from './Record'

const archivo = Archivo({
  subsets: ['latin'],
  axes: ['wdth'],
  variable: '--font-archivo',
  display: 'swap',
})

/** The record with its lettering and styles. */
export function Turntable(props: ComponentProps<typeof Record>) {
  return (
    <div className={`wl ${archivo.variable}`}>
      <Record {...props} />
    </div>
  )
}
