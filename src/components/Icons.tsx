import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement>

const base = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

export function DiscoIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden {...base} {...props}>
      <circle cx="32" cy="34" r="16" />
      <path d="M16 34h32M18 26h28M18 42h28M23 20h18M23 48h18" />
      <path d="M32 18c-6 5-6 27 0 32M32 18c6 5 6 27 0 32M32 18v32" />
      <path d="M32 4v10M6 34h4M54 34h4M12 16l4 4M52 16l-4 4M12 52l4-4M52 52l-4-4" />
    </svg>
  )
}

export function TentIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden {...base} {...props}>
      <path d="M32 4v12M32 4l9 3-9 3" />
      <path d="M32 16 6 40h52L32 16Z" />
      <path d="M32 16 14 40M32 16l-6 24M32 16v24M32 16l6 24M32 16l18 24" />
      <path d="M8 40v14h48V40M26 54V44h12v10" />
    </svg>
  )
}

export function MegaphoneIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden {...base} {...props}>
      <path d="M8 28v10h8l26 12V16L16 28H8Z" />
      <path d="M16 38l4 14h6l-3-12" />
      <path d="M42 16c6 4 6 30 0 34" />
      <path d="M50 18l6-6M52 30h8M50 42l6 6" />
    </svg>
  )
}

export function JugglerIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden {...base} {...props}>
      <circle cx="18" cy="18" r="3" />
      <circle cx="32" cy="8" r="3" />
      <circle cx="46" cy="18" r="3" />
      <path d="M6 40c6 0 10 2 14 8l4 8M58 40c-6 0-10 2-14 8l-4 8" />
      <path d="M20 48c2-4 6-6 10-6M44 48c-2-4-6-6-10-6" />
    </svg>
  )
}

export function ArrowIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden {...base} strokeWidth={2} {...props}>
      <path d="M3 12h17M14 6l6 6-6 6" />
    </svg>
  )
}

export function StarIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden fill="currentColor" {...props}>
      <path d="M12 0l2 10 10 2-10 2-2 10-2-10L0 12l10-2z" />
    </svg>
  )
}

export function InstagramIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden {...base} strokeWidth={2} {...props}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </svg>
  )
}

export function SoundCloudIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden fill="currentColor" {...props}>
      <path d="M11 7.5c.6-.3 1.3-.5 2-.5 2.6 0 4.7 2 5 4.5.3-.1.6-.1 1-.1 1.7 0 3 1.4 3 3.1S20.7 17.5 19 17.5h-8V7.5ZM9 8.5h1v9H9zM7 10h1v7.5H7zM5 11h1v6.5H5zM3 12.5h1v5H3zM1 14h1v3H1z" />
    </svg>
  )
}

export function SpotifyIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden {...props}>
      <circle cx="12" cy="12" r="10.5" fill="currentColor" />
      <path
        d="M6.5 9.5c4-1.2 8-.9 11 .9M7 12.8c3.4-1 6.6-.7 9.4.8M7.6 15.8c2.7-.7 5.2-.5 7.4.7"
        fill="none"
        stroke="var(--color-paper)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function YouTubeIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden {...props}>
      <rect x="1.5" y="5" width="21" height="14" rx="4" fill="currentColor" />
      <path d="M10 9v6l5-3z" fill="var(--color-paper)" />
    </svg>
  )
}

export const categoryIcons = {
  disco: DiscoIcon,
  tent: TentIcon,
  megaphone: MegaphoneIcon,
  juggler: JugglerIcon,
} as const

export type CategoryIconName = keyof typeof categoryIcons
