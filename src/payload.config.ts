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

import { collections } from './collections'
import { AlertSettings } from './globals/AlertSettings'
import { MerchSettings } from './globals/MerchSettings'
import { FeatureFlags } from './globals/FeatureFlags'
import { GettingHome } from './globals/GettingHome'
import { HomepageDesign } from './globals/HomepageDesign'
import { LegalPages } from './globals/LegalPages'
import { SiteSettings } from './globals/SiteSettings'
import { createCloudflareLogger } from './lib/logger'
import { TicketingSettings } from './globals/TicketingSettings'
import { dayBeforeEndpoints } from './lib/ticketing/dayBeforeEndpoint'
import { ticketingEndpoints } from './lib/ticketing/endpoints'
import { merchEndpoints } from './lib/merch/endpoints'
import { planEndpoints } from './lib/plan/endpoints'
import { tonightEndpoints } from './lib/plan/tonightStore'
import { galleryEndpoints } from './lib/galleryEndpoints'
import { passOnEndpoints } from './lib/passOn/endpoints'
import { newsletterEndpoints } from './lib/newsletter/endpoints'
import { backupEndpoints } from './lib/backups/endpoint'
import type { BackupStores } from './lib/backups/stores'
import { alertEndpoints } from './lib/alerts/endpoints'
import { newEventEndpoints } from './lib/admin/createNewEvent'
import { galleryPhotosEndpoints } from './lib/admin/galleryPhotos'
import { isFeatureOn } from './lib/featureFlags'
import { shrinkPhotos } from './lib/images/plugin'
import { cameraEndpoints } from './lib/camera/endpoint'
import { SHOTS_FOLDER } from './lib/camera/folder'
import { testOutbox } from './lib/testOutbox'
import { standInUrl } from './lib/ticketing/env'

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
const standIn = standInUrl()

const cloudflare =
  isCLI || isNextBuild || !isProduction
    ? await getCloudflareContextFromWrangler()
    : await getCloudflareContext({ async: true })

export default buildConfig({
  admin: {
    user: 'users',
    // Payload's default picture sends a hash of each person's email to gravatar.com.
    avatar: 'default',
    meta: { titleSuffix: ' · The Cirque' },
    components: {
      // Dark by default; anyone can still pick Light under Account → Theme.
      // AdminApp makes the admin installable, while that feature is on.
      providers: ['/components/admin/DefaultDarkTheme#DefaultDarkTheme', '/components/admin/AdminApp#AdminApp'],
      graphics: {
        Logo: '/components/admin/Brand#AdminLogo',
        Icon: '/components/admin/Brand#AdminIcon',
      },
      // On phones and tablets the menu slides over the page; this closes it and holds the focus.
      beforeNav: ['/components/admin/MenuDrawer#MenuDrawer'],
      beforeNavLinks: ['/components/admin/QuickNav#QuickNav'],
      // Home screen above Payload's own cards, which stay below as "Everything else".
      beforeDashboard: ['/components/admin/AdminHome#AdminHome'],
      views: {
        accounting: { Component: '/components/admin/AccountingView#AccountingView', path: '/accounting', meta: { title: 'Accounts' } },
        backups: { Component: '/components/admin/BackupsView#BackupsView', path: '/backups', meta: { title: 'Backups' } },
        newEvent: { Component: '/components/admin/NewEventView#NewEventView', path: '/new-event', meta: { title: 'Add an event' } },
        uploadPhotos: { Component: '/components/admin/UploadPhotosView#UploadPhotosView', path: '/upload-photos', meta: { title: 'Add photos' } },
      },
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  // Payload writes empty list cells as "<No Venue>", which reads like code.
  i18n: { translations: { en: { general: { noLabel: 'No {{label}}' } } } },
  auth: {
    // Cloudflare Workers refuse more than 100,000 PBKDF2 iterations, and Payload's default is
    // 600,000, so every password save (including the first admin signup) failed with
    // InvalidConfiguration. 100,000 is the highest count Payload supports that Workers allow.
    passwordHashIterations: 100000,
  },
  collections,
  globals: [SiteSettings, HomepageDesign, GettingHome, LegalPages, TicketingSettings, MerchSettings, AlertSettings, FeatureFlags],
  endpoints: [...ticketingEndpoints, ...dayBeforeEndpoints, ...merchEndpoints, ...passOnEndpoints, ...galleryEndpoints, ...cameraEndpoints, ...backupEndpoints, ...alertEndpoints, ...newEventEndpoints, ...galleryPhotosEndpoints, ...newsletterEndpoints, ...planEndpoints, ...tonightEndpoints],
  // Ticket emails go through Resend when RESEND_API_KEY is set; otherwise they are logged.
  // The e2e tests collect them instead, to read them.
  email: standIn
    ? testOutbox(standIn)
    : process.env.RESEND_API_KEY
      ? resendAdapter({
          apiKey: process.env.RESEND_API_KEY,
          defaultFromAddress: process.env.EMAIL_FROM || 'tickets@cirquewhis.com',
          defaultFromName: 'The Cirque',
        })
      : undefined,
  custom: {
    // Alerts go out through Cloudflare, so they still arrive when Resend is what broke (src/lib/alerts).
    alertMailer: cloudflare.env.ALERT_EMAIL,
    // What the nightly backup copies, and where to (docs/backups.md). Server only.
    backupStores: (): BackupStores => ({ db: cloudflare.env.D1, photos: cloudflare.env.R2, backups: cloudflare.env.BACKUPS }),
  },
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
    // Before r2Storage, which saves whatever this leaves on the request.
    shrinkPhotos({ collection: 'media', images: cloudflare.env.IMAGES, enabled: (req) => isFeatureOn(req.payload, 'shrinkPhotos') }),
    r2Storage({
      bucket: cloudflare.env.R2,
      // Guest photos get their own folder, which the nightly backup leaves out.
      collections: { media: true, shots: { prefix: SHOTS_FOLDER } },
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
