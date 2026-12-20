import type { Metadata, Viewport } from 'next'
import React from 'react'

import './door.css'

export const metadata: Metadata = {
  title: 'Door · Cirque',
  robots: { index: false },
}

export const viewport: Viewport = { themeColor: '#000000', colorScheme: 'dark' }

/**
 * Root layout for the door scanner. Deliberately plain: no site header, footer, fonts or
 * circus theme, so door staff get a black, high-contrast screen in a dark venue.
 */
export default function DoorLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-black text-white antialiased">
        <main id="main">{children}</main>
      </body>
    </html>
  )
}
