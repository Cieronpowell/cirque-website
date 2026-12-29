import type { Metadata } from 'next'
import { Josefin_Sans, Rye } from 'next/font/google'
import React from 'react'

import { Atmosphere } from '@/components/Atmosphere'
import { SiteFooter } from '@/components/SiteFooter'
import { SiteHeader } from '@/components/SiteHeader'
import { HouseLights } from '@/components/world/HouseLights'
import { houseLightsOn, linkPreviewsOn } from '@/lib/data'
import { sitePreview } from '@/lib/linkPreview'
import { getWorldData } from '@/lib/world'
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
  const world = (await houseLightsOn()) ? await getWorldData() : null
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${rye.variable} ${josefin.variable}`}>
      <body className="min-h-screen antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-cream focus:p-2 focus:text-ink">
          Skip to content
        </a>
        {world && <HouseLights data={world} />}
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
        <Atmosphere />
      </body>
    </html>
  )
}
