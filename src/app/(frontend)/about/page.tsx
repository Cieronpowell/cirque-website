import { PageHero } from '@/components/PageHero'
import { RichText } from '@/components/RichText'
import { TeamSection } from '@/components/TeamSection'
import { getPageBySlug, getTeamMembers } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'About' }

export default async function AboutPage() {
  const [page, team] = await Promise.all([getPageBySlug('about'), getTeamMembers()])
  return (
    <>
      <PageHero title={page?.title ?? 'About'} kicker="The Cirque Whistler" intro={page?.intro} />
      <section className="relative z-10 bg-ink px-4 pb-20 pt-10 md:px-6 md:pt-16">
        <div className="paper mx-auto max-w-3xl px-6 py-10 text-lg shadow-2xl md:px-12 md:py-14">
          {page ? (
            <RichText data={page.content} />
          ) : (
            <p>
              The Cirque is a Whistler music and events crew: club nights, guest DJs, a summer series and
              pop-ups.
            </p>
          )}
        </div>
      </section>
      <TeamSection members={team} />
    </>
  )
}
