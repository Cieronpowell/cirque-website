import type { TeamMember } from '@/payload-types'
import { mediaOf } from '@/lib/media'
import { initials } from '@/lib/team'
import { InstagramIcon } from './Icons'
import { Photo } from './Photo'

const tilts = ['-rotate-1', 'rotate-1', 'rotate-0', '-rotate-2']

/** "The team" on the About page, as pinned-up photo prints. Renders nothing when nobody is added. */
export function TeamSection({ members }: { members: TeamMember[] }) {
  if (!members.length) return null
  return (
    <section aria-labelledby="team-heading" className="relative z-10 bg-ink px-4 pb-20 md:px-6">
      <div className="mx-auto max-w-6xl">
        <h2 id="team-heading" className="rough font-display text-4xl text-cream md:text-6xl">
          The team
        </h2>
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 md:mt-10 md:grid-cols-3 md:gap-x-8 md:gap-y-12 lg:grid-cols-4">
          {members.map((m, i) => (
            <li key={m.id} data-testid="team-member">
              <TeamCard member={m} tilt={tilts[i % tilts.length]} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function TeamCard({ member, tilt }: { member: TeamMember; tilt: string }) {
  const img = mediaOf(member.photo)
  return (
    <div className={`bg-cream p-2 pb-4 text-stub-ink shadow-xl md:p-3 md:pb-5 ${tilt}`}>
      <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-night">
        {img ? (
          <Photo
            src={img.url}
            srcSet={img.srcSet}
            alt={img.alt || member.name}
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
            className="object-cover grayscale-[40%] contrast-110"
          />
        ) : (
          <span aria-hidden className="font-display text-5xl text-paper/60 md:text-7xl">
            {initials(member.name)}
          </span>
        )}
      </div>
      <div className="px-1 pt-3">
        <h3 className="break-words font-display text-xl leading-tight md:text-2xl">{member.name}</h3>
        {member.role && <p className="tracked mt-1 text-xs text-sepia">{member.role}</p>}
        {member.bio && <p className="mt-2 text-sm text-stub-ink/80">{member.bio}</p>}
        {member.instagram && (
          <a
            href={member.instagram}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${member.name} on Instagram`}
            className="mt-2 -ml-2 inline-flex min-h-11 items-center gap-2 px-2 text-sm font-bold hover:text-circus"
          >
            <InstagramIcon className="h-5 w-5" />
            Instagram
          </a>
        )}
      </div>
    </div>
  )
}
