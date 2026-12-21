import { PageHero } from '@/components/PageHero'
import { RichText } from '@/components/RichText'
import { getPageBySlug } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'About' }

export default async function AboutPage() {
  const page = await getPageBySlug('about')
  return (
    <>
      <PageHero title={page?.title ?? 'About'} kicker="Cirque Whistler" intro={page?.intro} />
      <section className="paper px-6 pb-20 pt-16">
        <div className="mx-auto max-w-3xl text-lg">
          {page ? (
            <RichText data={page.content} />
          ) : (
            <p>
              Cirque is a Whistler music and events crew throwing club nights, an annual weekend
              circus festival, promotions and pop-ups.
            </p>
          )}
        </div>
      </section>
    </>
  )
}
