import { MerchItem } from '@/components/MerchItem'
import { PageHero } from '@/components/PageHero'
import { getMerch } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Merch' }

export default async function MerchPage() {
  const items = await getMerch()
  return (
    <>
      <PageHero title="Merch" kicker="Official merch from the Cirque" />
      <section className="relative z-10 bg-ink px-4 pb-20 pt-10 md:px-6 md:pt-16">
        <div className="mx-auto max-w-6xl">
          {items.length ? (
            <ul className="grid grid-cols-2 gap-4 md:gap-8 lg:grid-cols-3">
              {items.map((m) => (
                <li key={m.id}>
                  <MerchItem item={m} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-dust">Merch drops soon. Sign up to hear first.</p>
          )}
        </div>
      </section>
    </>
  )
}
