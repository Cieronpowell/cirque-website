import { DJCard } from '@/components/DJCard'
import { PageHero } from '@/components/PageHero'
import { getDJs } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'DJs' }

export default async function DJsPage() {
  const djs = await getDJs()
  return (
    <>
      <PageHero title="DJs" kicker="Residents & guests" intro="The people behind the decks at Cirque." />
      <section className="paper px-6 pb-20 pt-16">
        <div className="mx-auto max-w-6xl">
          {djs.length ? (
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {djs.map((dj) => (
                <li key={dj.id}>
                  <DJCard dj={dj} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-center text-sepia">Lineup announcements coming soon.</p>
          )}
        </div>
      </section>
    </>
  )
}
