/**
 * Fills an empty database with sample content so the site has something to show.
 * Run with: pnpm seed
 * Every sample is a placeholder: replace it in the admin with real Cirque content.
 */
import { getPayload } from 'payload'

import config from '../payload.config'

const para = (text: string) => ({
  type: 'paragraph',
  version: 1,
  children: [{ type: 'text', text, version: 1, detail: 0, format: 0, mode: 'normal', style: '' }],
  direction: 'ltr' as const,
  format: '' as const,
  indent: 0,
  textFormat: 0,
})
const rich = (...paragraphs: string[]) => ({
  root: {
    type: 'root',
    version: 1,
    children: paragraphs.map(para),
    direction: 'ltr' as const,
    format: '' as const,
    indent: 0,
  },
})

const DEV_PASSWORD = 'change-me-please'

/** Local databases may use a default admin login; anything else must set a strong password. */
export function seedAdminCredentials(env: Record<string, string | undefined>) {
  // NODE_ENV=production makes Wrangler use the real Cloudflare database.
  const isLocal = env.NODE_ENV !== 'production'
  const email = env.SEED_ADMIN_EMAIL || 'admin@cirque.local'
  const password = env.SEED_ADMIN_PASSWORD || (isLocal ? DEV_PASSWORD : '')
  if (!isLocal && (password.length < 12 || password === DEV_PASSWORD)) {
    throw new Error('Set SEED_ADMIN_PASSWORD (12+ characters) before seeding a Cloudflare database.')
  }
  return { email, password }
}

export async function seed() {
  const payload = await getPayload({ config })

  const existing = await payload.count({ collection: 'events' })
  if (existing.totalDocs > 0) {
    payload.logger.info('Events already exist, skipping seed.')
    return
  }

  const users = await payload.count({ collection: 'users' })
  if (users.totalDocs === 0) {
    const { email: adminEmail, password: adminPassword } = seedAdminCredentials(process.env)
    await payload.create({ collection: 'users', data: { email: adminEmail, password: adminPassword } })
    payload.logger.info(`Created admin ${adminEmail}`)
  }

  const events = [
    {
      title: 'Cirque Club Night',
      date: '2027-01-17T22:00:00-08:00',
      venue: '',
      category: 'club-nights' as const,
      summary: 'An intimate night of house and techno under the disco ball.',
      featured: true,
    },
    {
      title: 'Cirque Takeover',
      date: '2027-02-06T22:00:00-08:00',
      venue: 'The GLC',
      category: 'club-nights' as const,
      summary: 'Cirque takes over The GLC for one night only.',
      featured: true,
    },
    {
      title: 'Cirque Festival',
      date: '2027-03-13T16:00:00-07:00',
      venue: '',
      category: 'festival' as const,
      summary: 'Our annual weekend circus gathering.',
      featured: true,
    },
  ]
  for (const e of events) {
    await payload.create({
      collection: 'events',
      data: {
        ...e,
        city: 'Whistler, BC',
        description: rich('Sample event. Edit or delete this in the admin under Events.'),
        _status: 'published',
      },
    })
  }

  await payload.create({
    collection: 'pages',
    data: {
      title: 'About Cirque',
      slug: 'about',
      intro: 'Vintage circus meets rave, at the foot of the mountains.',
      content: rich(
        'Cirque is a Whistler music and events crew. We throw club nights, an annual weekend circus festival, promotions and pop-ups.',
        'Sample text. Edit this page in the admin under Pages.',
      ),
      _status: 'published',
    },
  })

  for (const m of [
    { name: 'Big Top Tee', price: 40, sizes: ['S', 'M', 'L', 'XL'] as const, description: 'Sample product.' },
    { name: 'Cirque Toque', price: 30, sizes: ['One size'] as const, description: 'Sample product.' },
  ]) {
    await payload.create({ collection: 'merch', data: { ...m, sizes: [...m.sizes], available: true } })
  }

  await payload.updateGlobal({
    slug: 'site-settings',
    data: { socials: { instagram: 'https://www.instagram.com/thecirquewhis/' } },
  })

  payload.logger.info('Seed complete.')
}

