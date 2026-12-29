import { getHomepageEvents, getSiteSettings } from '@/lib/data'
import type { Design } from '../types'
import { BelowHero } from './BelowHero'
import { Hero } from './Hero'

/** The basic site's homepage. It is also what anyone whose device asks for less motion sees, whichever design is live. */
async function Home() {
  const [settings, events] = await Promise.all([getSiteSettings(), getHomepageEvents(3)])
  return (
    <>
      <Hero settings={settings} />
      <BelowHero settings={settings} events={events} />
    </>
  )
}

export default { Home } satisfies Design
