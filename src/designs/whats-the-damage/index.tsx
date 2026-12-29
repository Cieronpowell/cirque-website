import { getHomepageEvents, getSiteSettings } from '@/lib/data'
import { BelowHero } from '../basic/BelowHero'
import { Hero } from '../basic/Hero'
import type { Design } from '../types'
import { damageEvents } from './lib/events'
import { Damage } from './parts'

/** The game takes the place of the basic site's sign. The rest of the page is the basic site's. */
async function Home() {
  const [settings, events] = await Promise.all([getSiteSettings(), getHomepageEvents(3)])
  return (
    <>
      <Damage events={damageEvents(events)}>
        <Hero settings={settings} />
      </Damage>
      <BelowHero settings={settings} events={events} />
    </>
  )
}

export default { Home } satisfies Design
