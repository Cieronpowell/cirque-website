import { postgresAdapter } from '@payloadcms/db-postgres'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { Events } from './collections/Events'
import { Gallery } from './collections/Gallery'
import { Merch } from './collections/Merch'
import { Pages } from './collections/Pages'
import { Subscribers } from './collections/Subscribers'
import { SiteSettings } from './globals/SiteSettings'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

/**
 * Postgres in CI and production (schema changes go through migrations in src/migrations);
 * a local SQLite file for quick development, where the schema updates itself.
 */
function database(url: string) {
  if (url.startsWith('postgres')) {
    return postgresAdapter({
      pool: { connectionString: url },
      migrationDir: path.resolve(dirname, 'migrations'),
      push: false,
    })
  }
  return sqliteAdapter({ client: { url } })
}

export default buildConfig({
  admin: {
    user: Users.slug,
    meta: { titleSuffix: ' · Cirque Admin' },
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [Events, Pages, Gallery, Merch, Subscribers, Media, Users],
  globals: [SiteSettings],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: database(process.env.DATABASE_URL || ''),
  sharp,
  plugins: [],
})
