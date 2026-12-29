'use client'

import { Anton } from 'next/font/google'
import type { ReactNode } from 'react'

import './burn-the-bill.css'

// Not preloaded: the link for that goes on every homepage, whichever design is live.
const anton = Anton({ weight: '400', subsets: ['latin'], variable: '--font-giant', display: 'swap', preload: false })

/** Brings the poster typeface and styles. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <div data-bill className={anton.variable}>
      {children}
    </div>
  )
}
