import Link from 'next/link'

import { BigTop } from '@/components/BigTop'
import { Crowd } from '@/components/Crowd'
import { Curtains } from '@/components/Curtains'
import { Scallop } from '@/components/Scallop'
import { EventCard } from '@/components/EventCard'
import { ArrowIcon, categoryIcons, StarIcon, type CategoryIconName } from '@/components/Icons'
import { NewsletterForm } from '@/components/NewsletterForm'
import { Socials } from '@/components/Socials'
import { StageLights } from '@/components/StageLights'
import { getSiteSettings, getUpcomingEvents } from '@/lib/data'
import { mediaOf } from '@/lib/media'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const [settings, events] = await Promise.all([getSiteSettings(), getUpcomingEvents({ limit: 3 })])
  const hero = mediaOf(settings.heroImage)
  const taglineParts = settings.tagline.split('✶').map((s) => s.trim()).filter(Boolean)

  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_at_50%_35%,#7a0a12_0%,#3a0d10_40%,#120607_80%)] pb-24 pt-28">
        {hero && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={hero.url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40 mix-blend-luminosity" />
        )}
        <StageLights />
        <Curtains />
        <StarIcon aria-hidden className="animate-twinkle absolute left-8 top-10 z-20 h-8 w-8 text-cream" />
        <StarIcon aria-hidden className="animate-twinkle absolute right-8 top-10 z-20 h-8 w-8 text-cream [animation-delay:-1.5s]" />

        <Crowd className="absolute inset-x-0 top-[340px] z-0 h-32 w-full md:top-[430px] md:h-40" />
        <div className="relative z-10 mx-auto max-w-6xl px-6">
          <div className="relative mx-auto max-w-3xl text-center">
            <BigTop className="mx-auto -mb-40 w-full max-w-2xl opacity-70 md:-mb-56" />
            <h1 className="relative">
              <span className="block font-display text-6xl uppercase leading-none text-cream drop-shadow-[0_4px_0_#7a0a12] sm:text-7xl md:text-9xl">
                Cirque
              </span>
              <span className="tracked mt-2 flex items-center justify-center gap-4 text-xl text-cream md:text-2xl">
                <StarIcon aria-hidden className="h-4 w-4" />
                Whistler
                <StarIcon aria-hidden className="h-4 w-4" />
              </span>
            </h1>
          </div>

          <p className="tracked relative mt-24 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-cream md:text-base">
            {taglineParts.map((p, i) => (
              <span key={p} className="flex items-center gap-6">
                {i > 0 && <StarIcon aria-hidden className="h-3 w-3" />}
                {p}
              </span>
            ))}
          </p>

          <ul className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {settings.categories.map((c) => {
              const Icon = categoryIcons[c.icon as CategoryIconName] ?? categoryIcons.disco
              return (
                <li key={c.title}>
                  <Link
                    href={c.link || '/events'}
                    className="ticket group flex h-full flex-col items-center bg-ink/70 px-6 py-8 text-center text-cream backdrop-blur-sm transition-colors hover:bg-burgundy/80"
                  >
                    <Icon className="h-16 w-16 text-paper" />
                    <h2 className="tracked mt-4 text-2xl font-bold">{c.title}</h2>
                    {c.subtitle && <p className="tracked mt-2 text-xs text-cream/80">{c.subtitle}</p>}
                    <span className="mt-auto pt-5">
                      <ArrowIcon className="h-6 w-6 transition-transform group-hover:translate-x-1" />
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
        <Scallop />
      </section>

      {/* UPCOMING + NEWSLETTER */}
      <section className="paper px-6 pb-16 pt-12">
        <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[1fr_300px]">
          <div>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <h2 className="flex items-center gap-3 font-display text-4xl text-circus md:text-5xl">
                <StarIcon aria-hidden className="h-6 w-6" />
                Upcoming
                <StarIcon aria-hidden className="h-6 w-6" />
              </h2>
              <Link
                href="/events"
                className="tracked inline-flex items-center gap-2 rounded-full border-2 border-circus px-4 py-1.5 text-xs font-bold text-circus hover:bg-circus hover:text-cream"
              >
                View all events <ArrowIcon className="h-4 w-4" />
              </Link>
            </div>
            {events.length ? (
              <div className="grid gap-5 md:grid-cols-3">
                {events.map((e) => (
                  <EventCard key={e.id} event={e} />
                ))}
              </div>
            ) : (
              <p className="rounded-lg border-2 border-dashed border-sepia/40 p-8 text-center text-sepia">
                New dates are coming soon. Sign up to hear first.
              </p>
            )}
          </div>

          <aside className="flex flex-col items-center border-sepia/30 text-center lg:border-l lg:pl-10">
            <StarIcon aria-hidden className="h-10 w-10 text-circus" />
            <h2 className="tracked mt-4 text-xl font-bold">{settings.newsletter.heading}</h2>
            <p className="tracked mb-6 mt-1 text-xs">{settings.newsletter.subheading}</p>
            <NewsletterForm />
            <Socials links={settings.socials} className="mt-4" />
          </aside>
        </div>
      </section>
    </>
  )
}
