import type { Metadata, Viewport } from 'next'
import React from 'react'

import { DoorApp } from '@/components/tickets/DoorApp'

import './door.css'

export const metadata: Metadata = {
  title: 'Door · The Cirque',
  robots: { index: false },
  appleWebApp: { capable: true, title: 'The Cirque', statusBarStyle: 'black' },
  icons: { icon: '/door-app/icon-192.png', apple: '/door-app/icon-180.png' },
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
        {/* Not metadata.manifest: that leaves out the login cookie, and the dev site is behind a login. */}
        <link rel="manifest" href="/door.webmanifest" crossOrigin="use-credentials" />
        <DoorApp />
        <main id="main">{children}</main>
      </body>
    </html>
  )
}
