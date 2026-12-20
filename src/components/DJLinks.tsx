import type { Dj } from '@/payload-types'
import { djLinks } from '@/lib/djs'
import { InstagramIcon, SoundCloudIcon, SpotifyIcon } from './Icons'

const icons = { instagram: InstagramIcon, soundcloud: SoundCloudIcon, spotify: SpotifyIcon } as const

/** A DJ's music and social links as buttons. Renders nothing when there are none. */
export function DJLinks({ name, links }: { name: string; links: Dj['links'] }) {
  const shown = djLinks(links)
  if (!shown.length) return null
  return (
    <ul aria-label={`${name} links`} className="flex flex-wrap gap-3">
      {shown.map(({ key, label, url }) => {
        const Icon = key in icons ? icons[key as keyof typeof icons] : null
        return (
          <li key={key}>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${name} on ${label}`}
              className="tracked inline-flex items-center gap-2 rounded-full border-2 border-circus px-4 py-1.5 text-xs font-bold text-circus hover:bg-circus hover:text-cream"
            >
              {Icon && <Icon className="h-4 w-4" />}
              {label}
            </a>
          </li>
        )
      })}
    </ul>
  )
}
