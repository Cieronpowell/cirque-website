import { Starburst } from './Starburst'
import { isSpelled } from './world/engine/journey'

/**
 * Header for inner pages (design 1b): a small red label over a large left-aligned title,
 * slim curtains at the edges, one swinging spotlight and a turning starburst.
 */
export function PageHero({
  title,
  intro,
  kicker,
}: {
  title: string
  intro?: string | null
  kicker?: string | null
}) {
  return (
    <section data-page-hero data-spelled={isSpelled(title) || undefined} className="relative overflow-hidden border-b border-cream/15 bg-[radial-gradient(ellipse_at_75%_15%,#3e0e11_0%,#1a0809_50%,#0d0909_85%)] px-5 pb-8 pt-24 md:px-8 md:pb-11 md:pt-40">
      <div
        aria-hidden
        className="curtain animate-sway absolute left-0 top-0 hidden h-full w-[70px] opacity-60 md:block"
        style={{ clipPath: 'polygon(0 0, 100% 0, 40% 100%, 0 100%)' }}
      />
      <div
        aria-hidden
        className="curtain animate-sway absolute right-0 top-0 h-full w-9 opacity-55 [animation-delay:-3s] md:w-[70px]"
        style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 60% 100%)' }}
      />
      <div
        aria-hidden
        className="animate-swing absolute -top-5 right-[22%] h-[120%] w-32 blur-[14px] [animation-delay:-3s]"
        style={{ background: 'linear-gradient(180deg, rgb(200 40 40 / 0.4), transparent)' }}
      />
      <div className="relative mx-auto flex max-w-6xl items-end justify-between gap-8">
        <div className="min-w-0">
          {kicker && <p className="tracked text-xs font-bold text-ember md:text-sm">{kicker}</p>}
          <h1 className="rough mt-2 font-display text-5xl leading-none text-cream [text-shadow:0_4px_0_#4a1013] md:text-8xl">
            {title}
          </h1>
          {intro && <p className="mt-4 max-w-2xl text-base text-dust md:text-lg">{intro}</p>}
        </div>
        <Starburst className="hidden h-24 w-24 shrink-0 text-circus opacity-70 md:block" />
      </div>
    </section>
  )
}
