import fs from 'fs'
import { resendAdapter } from '@payloadcms/email-resend'
import path from 'path'
import { sqliteD1Adapter } from '@payloadcms/db-d1-sqlite'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { r2Storage } from '@payloadcms/storage-r2'
import { type CloudflareContext, getCloudflareContext } from '@opennextjs/cloudflare'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import type { GetPlatformProxyOptions } from 'wrangler'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { Events } from './collections/Events'
import { DJs } from './collections/DJs'
import { Galleries } from './collections/Galleries'
import { Merch } from './collections/Merch'
import { Pages } from './collections/Pages'
import { Subscribers } from './collections/Subscribers'
import { SiteSettings } from './globals/SiteSettings'
import { createCloudflareLogger } from './lib/logger'
import { TicketTiers } from './collections/ticketing/TicketTiers'
import { PromoCodes } from './collections/ticketing/PromoCodes'
import { Orders } from './collections/ticketing/Orders'
import { Tickets } from './collections/ticketing/Tickets'
import { LedgerEntries } from './collections/ticketing/LedgerEntries'
import { TicketingSettings } from './globals/TicketingSettings'
import { ticketingEndpoints } from './lib/ticketing/endpoints'
import { galleryEndpoints } from './lib/galleryEndpoints'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const realpath = (value: string) => {
  try {
    return fs.existsSync(value) ? fs.realpathSync(value) : undefined
  } catch {
    return undefined
  }
}

// The Payload and Next CLIs run in Node, outside the Worker, so they reach D1 and R2 through
// Wrangler: a local copy in .wrangler/ during development, the real ones when NODE_ENV=production
// (unless LOCAL_BINDINGS=1).
const isCLI = process.argv.some((value) => {
  const resolved = realpath(value)
  if (!resolved) return false
  return (
    resolved.endsWith(path.join('payload', 'bin.js')) ||
    resolved.endsWith(path.join('next', 'dist', 'bin', 'next'))
  )
})
const isProduction = process.env.NODE_ENV === 'production'
// `next build` also loads this config while collecting page data, outside any Worker.
const isNextBuild = process.env.NEXT_PHASE === 'phase-production-build'

const cloudflare =
  isCLI || isNextBuild || !isProduction
    ? await getCloudflareContextFromWrangler()
    : await getCloudflareContext({ async: true })

export default buildConfig({
  admin: {
    user: Users.slug,
    meta: { titleSuffix: ' · Cirque' },
    // Cieron asked for dark by default (2026-12-21). 'dark' also hides the light/dark switch.
    theme: 'dark',
    components: {
      graphics: {
        Logo: '/components/admin/Brand#AdminLogo',
        Icon: '/components/admin/Brand#AdminIcon',
      },
      beforeNavLinks: ['/components/admin/QuickNav#QuickNav'],
      views: {
        accounting: { Component: '/components/admin/AccountingView#AccountingView', path: '/accounting' },
      },
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  auth: {
    // Cloudflare Workers refuse more than 100,000 PBKDF2 iterations, and Payload's default is
    // 600,000, so every password save (including the first admin signup) failed with
    // InvalidConfiguration. 100,000 is the highest count Payload supports that Workers allow.
    passwordHashIterations: 100000,
  },
  // Order sets the admin menu: Events & DJs, Tickets & sales, Money, Website, People.
  collections: [
    Events,
    DJs,
    Galleries,
    TicketTiers,
    PromoCodes,
    Orders,
    Tickets,
    LedgerEntries,
    Pages,
    Merch,
    Media,
    Subscribers,
    Users,
  ],
  globals: [SiteSettings, TicketingSettings],
  endpoints: [...ticketingEndpoints, ...galleryEndpoints],
  // Ticket emails go through Resend when RESEND_API_KEY is set; otherwise they are logged.
  email: process.env.RESEND_API_KEY
    ? resendAdapter({
        apiKey: process.env.RESEND_API_KEY,
        defaultFromAddress: process.env.EMAIL_FROM || 'tickets@cirquewhis.com',
        defaultFromName: 'Cirque',
      })
    : undefined,
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  // The site doesn't use GraphQL, and Payload's GraphQL isn't fully supported on Workers yet.
  graphQL: { disable: true },
  telemetry: false,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  // Migrations run once per deploy (pnpm run deploy:database), not on every Worker start.
  db: sqliteD1Adapter({ binding: cloudflare.env.D1 }),
  logger: isProduction ? createCloudflareLogger(process.env.PAYLOAD_LOG_LEVEL || 'info') : undefined,
  plugins: [
    r2Storage({
      bucket: cloudflare.env.R2,
      collections: { media: true },
    }),
  ],
})

function getCloudflareContextFromWrangler(): Promise<CloudflareContext> {
  // Hidden from the bundler: Wrangler only exists in Node, never inside the Worker.
  return import(/* webpackIgnore: true */ `${'__wrangler'.replaceAll('_', '')}`).then(
    ({ getPlatformProxy }) =>
      getPlatformProxy({
        environment: process.env.CLOUDFLARE_ENV,
        // CI and local production builds set LOCAL_BINDINGS=1 to stay on the local copy.
        remoteBindings: isProduction && process.env.LOCAL_BINDINGS !== '1' && !isNextBuild,
        // `next build` loads this config in several processes at once; give each a throwaway
        // in-memory database so they don't lock each other (no real data is read at build time).
        ...(isNextBuild ? { persist: false } : {}),
      } satisfies GetPlatformProxyOptions),
  )
}
