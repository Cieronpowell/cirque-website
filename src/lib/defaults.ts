import type { SiteSetting } from '@/payload-types'

/**
 * What Site settings starts out with. These fill the fields in the admin, so the site only ever shows
 * what editors can see there. Don't fall back to them on the site: clearing a field must stick.
 */
export const defaultCategories: NonNullable<SiteSetting['categories']> = [
  { title: 'Underground Events', subtitle: 'Intimate shows & takeovers', icon: 'disco', link: '/events?category=club-nights' },
  { title: 'Summer Series', subtitle: 'Our summer weekend gatherings', icon: 'tent', link: '/events?category=festival' },
  { title: 'Guest DJs', subtitle: 'Touring artists & special guests', icon: 'megaphone', link: '/events?category=promotions' },
  { title: 'Pop Ups', subtitle: 'Surprise shows, special projects & more', icon: 'juggler', link: '/events?category=events' },
]

export const defaultInstagram = 'https://www.instagram.com/thecirquewhis/'
