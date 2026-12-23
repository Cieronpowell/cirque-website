import { StarIcon } from '@/components/Icons'
import { NewsletterForm } from '@/components/NewsletterForm'
import { PageHero } from '@/components/PageHero'
import { Socials } from '@/components/Socials'
import { getSiteSettings, legalPagesOn } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Sign up' }

export default async function SignupPage() {
  const [settings, legal] = await Promise.all([getSiteSettings(), legalPagesOn()])
  return (
    <>
      <PageHero title="Sign up" kicker="Mailing list" intro="Presale links, lineups and secret shows, before anyone else." />
      <section className="relative z-10 bg-ink px-4 pb-20 pt-10 md:px-6 md:pt-16">
        <div className="stub mx-auto max-w-md bg-cream px-8 pb-8 pt-6 text-stub-ink shadow-2xl md:px-10">
          <p className="tracked flex items-center justify-between border-b-2 border-dashed border-stub-ink/30 pb-3 text-xs font-bold text-circus">
            <span>Admit one</span>
            <StarIcon aria-hidden className="h-5 w-5" />
          </p>
          {settings.newsletter.heading && <h2 className="mt-5 font-display text-3xl leading-tight">{settings.newsletter.heading}</h2>}
          <div className="mt-6">
            <NewsletterForm source="signup-page" withName privacyLink={legal} />
          </div>
        </div>
        <div className="mt-10 flex flex-col items-center gap-3">
          <p className="tracked text-xs text-dust">Follow along</p>
          <Socials links={settings.socials} className="[&_a]:text-cream" />
        </div>
      </section>
    </>
  )
}
