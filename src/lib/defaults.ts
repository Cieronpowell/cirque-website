import type { SiteSetting } from '@/payload-types'

/** Used until the matching fields are filled in under Site settings in the admin. */
export const defaultCategories: NonNullable<SiteSetting['categories']> = [
  { title: 'Club Nights', subtitle: 'Intimate shows & takeovers', icon: 'disco', link: '/events?category=club-nights' },
  { title: 'Festival', subtitle: 'Our annual weekend circus gathering', icon: 'tent', link: '/events?category=festival' },
  { title: 'Promotions', subtitle: 'Ticket deals, giveaways & partner events', icon: 'megaphone', link: '/events?category=promotions' },
  { title: 'Events', subtitle: 'Pop-ups, special projects & more', icon: 'juggler', link: '/events?category=events' },
]

export const defaultSocials = {
  instagram: 'https://www.instagram.com/thecirquewhis/',
  soundcloud: '',
  spotify: '',
  youtube: '',
}
