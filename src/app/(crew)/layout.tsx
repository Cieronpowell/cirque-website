import type { Metadata, Viewport } from 'next'
import React from 'react'

import '../(door)/door.css'

export const metadata: Metadata = { title: 'Run sheet · The Cirque', robots: { index: false } }

export const viewport: Viewport = { themeColor: '#000000', colorScheme: 'dark' }

/** Root layout for the crew's run sheet: plain, black and high contrast like the door page, for reading backstage. */
export default function CrewLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-black text-white antialiased">
        <main id="main">{children}</main>
      </body>
    </html>
  )
}
