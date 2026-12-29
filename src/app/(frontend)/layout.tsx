import type { Metadata } from 'next'
import { Josefin_Sans, Rye } from 'next/font/google'
import React from 'react'

import { Atmosphere } from '@/components/Atmosphere'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { designForVisitor } from '@/designs'
import { LESS_MOTION_SCRIPT } from '@/designs/lessMotion'
import { DEFAULT_DESIGN } from '@/designs/list'
import { linkPreviewsOn } from '@/lib/data'
import { sitePreview } from '@/lib/linkPreview'
import './globals.css'

const rye = Rye({ weight: '400', subsets: ['latin'], variable: '--font-rye', display: 'swap' })
const josefin = Josefin_Sans({
  weight: ['400', '600', '700'],
  subsets: ['latin'],
  variable: '--font-josefin',
  display: 'swap',
})

const metadata: Metadata = {
  title: { default: 'The Cirque Whistler', template: '%s · The Cirque Whistler' },
  description: 'Music, events and promotions in Whistler, BC. Club nights, our annual circus festival and more.',
}

export async function generateMetadata(): Promise<Metadata> {
  return (await linkPreviewsOn()) ? { ...metadata, ...sitePreview() } : metadata
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { picked, Backdrop, Deck } = await designForVisitor()
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${rye.variable} ${josefin.variable}`}>
      <head>{picked !== DEFAULT_DESIGN && <script dangerouslySetInnerHTML={{ __html: LESS_MOTION_SCRIPT }} />}</head>
      <body className="min-h-screen antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-cream focus:p-2 focus:text-ink">
          Skip to content
        </a>
        {Backdrop && <Backdrop />}
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
        {Deck && <Deck />}
        <Atmosphere />
      </body>
    </html>
  )
}
