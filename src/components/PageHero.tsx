import { StarIcon } from './Icons'
import { Scallop } from './Scallop'
import { StageLights } from './StageLights'

/** Compact dark header for inner pages. */
export function PageHero({ title, intro }: { title: string; intro?: string | null }) {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-ink via-burgundy to-[#5a0a10] px-6 pb-20 pt-36 text-center">
      <StageLights />
      <div className="relative">
        <h1 className="flex items-center justify-center gap-4 font-display text-4xl uppercase text-cream md:text-6xl">
          <StarIcon className="h-6 w-6 text-circus" />
          {title}
          <StarIcon className="h-6 w-6 text-circus" />
        </h1>
        {intro && <p className="tracked mx-auto mt-5 max-w-2xl text-sm text-cream/80">{intro}</p>}
      </div>
      <Scallop />
    </section>
  )
}
