import { InstagramIcon, SoundCloudIcon, SpotifyIcon, YouTubeIcon } from './Icons'

type Links = { instagram?: string; soundcloud?: string; spotify?: string; youtube?: string }

const items = [
  { key: 'instagram', label: 'Instagram', Icon: InstagramIcon },
  { key: 'soundcloud', label: 'SoundCloud', Icon: SoundCloudIcon },
  { key: 'spotify', label: 'Spotify', Icon: SpotifyIcon },
  { key: 'youtube', label: 'YouTube', Icon: YouTubeIcon },
] as const

export function Socials({ links, className = '' }: { links: Links; className?: string }) {
  const shown = items.filter((i) => links[i.key])
  if (!shown.length) return null
  return (
    <ul className={`flex items-center gap-6 ${className}`}>
      {shown.map(({ key, label, Icon }) => (
        <li key={key}>
          <a
            href={links[key]}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`The Cirque on ${label}`}
            className="block text-circus transition-transform hover:scale-110"
          >
            <Icon className="h-8 w-8" />
          </a>
        </li>
      ))}
    </ul>
  )
}
