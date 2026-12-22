import { DJCard } from '@/components/DJCard'
import { PageHero } from '@/components/PageHero'
import { getDJs } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'DJs' }

export default async function DJsPage() {
  const djs = await getDJs()
  return (
    <>
      <PageHero title="DJs" kicker="Residents & guests" intro="The people behind the decks at the Cirque." />
      <section className="relative z-10 bg-ink px-4 pb-20 pt-10 md:px-6 md:pt-16">
        <div className="mx-auto max-w-6xl">
          {djs.length ? (
            <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:gap-x-8 md:gap-y-12 lg:grid-cols-4">
              {djs.map((dj, i) => (
                <li key={dj.id}>
                  <DJCard dj={dj} tilt={i} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-dust">Lineup announcements coming soon.</p>
          )}
        </div>
      </section>
    </>
  )
}
