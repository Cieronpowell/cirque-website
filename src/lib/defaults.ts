import type { SiteSetting } from '@/payload-types'

/** Used until the matching fields are filled in under Site settings in the admin. */
export const defaultCategories: NonNullable<SiteSetting['categories']> = [
  { title: 'Underground Events', subtitle: 'Intimate shows & takeovers', icon: 'disco', link: '/events?category=club-nights' },
  { title: 'Summer Series', subtitle: 'Our summer weekend gatherings', icon: 'tent', link: '/events?category=festival' },
  { title: 'Guest DJs', subtitle: 'Touring artists & special guests', icon: 'megaphone', link: '/events?category=promotions' },
  { title: 'Pop Ups', subtitle: 'Surprise shows, special projects & more', icon: 'juggler', link: '/events?category=events' },
]

export const defaultSocials = {
  instagram: 'https://www.instagram.com/thecirquewhis/',
  soundcloud: '',
  spotify: '',
  youtube: '',
}
