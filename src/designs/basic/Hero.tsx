import Link from '@/components/SiteLink'

import type { getSiteSettings } from '@/lib/data'
import { mediaOf } from '@/lib/media'
import { ArrowIcon, StarIcon } from '@/components/Icons'
import { MarqueeSign } from '@/components/MarqueeSign'
import { Photo } from '@/components/Photo'
import { Starburst } from '@/components/Starburst'

const curtainClip = {
  left: 'polygon(0 0, 100% 0, 60% 100%, 0 100%)',
  right: 'polygon(0 0, 100% 0, 100% 100%, 40% 100%)',
}

/** The top of the homepage: curtains, swinging spotlights and the bulb-lit sign. */
export function Hero({ settings }: { settings: Pick<Awaited<ReturnType<typeof getSiteSettings>>, 'heroImage' | 'categories'> }) {
  const hero = mediaOf(settings.heroImage)
  return (
    <section className="relative overflow-hidden bg-[radial-gradient(ellipse_at_50%_34%,#4a1013_0%,#22090b_42%,#0d0909_78%)] pb-12 pt-24 md:pb-24 md:pt-40">
      {hero && (
        <Photo src={hero.url} srcSet={hero.srcSet} alt="" fill sizes="100vw" priority className="object-cover opacity-30 mix-blend-luminosity" />
      )}
      <div aria-hidden className="curtain animate-sway absolute left-0 top-0 h-full w-12 opacity-85 md:h-[760px] md:w-36" style={{ clipPath: curtainClip.left }} />
      <div aria-hidden className="curtain animate-sway absolute right-0 top-0 h-full w-12 opacity-85 [animation-delay:-3s] md:h-[760px] md:w-36" style={{ clipPath: curtainClip.right }} />
      <div aria-hidden className="animate-swing absolute -top-5 left-[30%] h-[780px] w-20 blur-[14px] md:left-[34%] md:w-36" style={{ background: 'linear-gradient(180deg, rgb(200 40 40 / 0.4), transparent)' }} />
      <div aria-hidden className="animate-swing absolute -top-5 right-[34%] hidden h-[780px] w-36 blur-[14px] [animation-delay:-3s] md:block" style={{ background: 'linear-gradient(180deg, rgb(200 40 40 / 0.4), transparent)' }} />
      <Starburst className="absolute left-[7%] top-44 hidden h-24 w-24 text-circus opacity-75 md:block" />
      <StarIcon aria-hidden className="animate-twinkle absolute left-16 top-24 hidden h-7 w-7 text-cream md:block" />
      <StarIcon aria-hidden className="animate-twinkle absolute right-16 top-24 hidden h-7 w-7 text-cream [animation-delay:-1.2s] md:block" />

      <div className="relative z-10 mx-auto max-w-6xl px-8 md:px-6">
        <MarqueeSign className="mx-auto max-w-3xl px-4 pb-5 pt-6 md:px-10 md:pb-7 md:pt-8">
          <p className="tracked text-xs text-dust md:text-sm">Whistler, BC</p>
          <h1 className="mt-1 md:mt-2">
            <span className="rough block font-display text-6xl leading-none text-cream [text-shadow:0_5px_0_#4a1013] sm:text-8xl md:text-[150px]">
              <span className="block text-3xl sm:text-5xl md:text-7xl">The</span> Cirque
            </span>
          </h1>
          <p className="tracked mt-3 text-xs text-dust md:mt-8 md:text-sm">Club nights · Guest DJs · Summer series</p>
        </MarqueeSign>

        {settings.categories.length > 0 && (
          <ul className="mt-12 grid grid-cols-2 gap-3 md:mt-20 md:gap-7 lg:grid-cols-4">
            {settings.categories.map((c) => (
              <li key={c.id ?? c.title}>
                <Link
                  href={c.link || '/events'}
                  className="stub group flex h-full flex-col items-center border border-cream/50 bg-ink/80 px-3 py-5 text-center text-cream transition-transform duration-200 hover:-translate-y-1.5 hover:-rotate-2 hover:bg-oxblood/60 md:min-h-72 md:px-5 md:py-9"
                >
                  <span className="tracked text-xs font-bold text-ember">Admit one</span>
                  <h2 className="tracked mt-2 text-sm font-bold md:mt-5 md:text-xl">{c.title}</h2>
                  {c.subtitle && <p className="mt-1 text-xs text-dust md:tracked md:mt-3">{c.subtitle}</p>}
                  <span className="mt-auto hidden w-full border-t border-dashed border-cream/40 pt-4 md:block">
                    <ArrowIcon className="mx-auto h-5 w-5 transition-transform group-hover:translate-x-1" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
