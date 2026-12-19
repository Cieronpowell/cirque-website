import { StarIcon } from '@/components/Icons'
import { NewsletterForm } from '@/components/NewsletterForm'
import { PageHero } from '@/components/PageHero'
import { Socials } from '@/components/Socials'
import { getSiteSettings } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Sign up' }

export default async function SignupPage() {
  const settings = await getSiteSettings()
  return (
    <>
      <PageHero title="Join the Circus" intro="Be first to hear about lineups, presales, promos and secret shows." />
      <section className="paper px-6 pb-20 pt-16">
        <div className="mx-auto flex max-w-md flex-col items-center text-center">
          <StarIcon aria-hidden className="h-10 w-10 text-circus" />
          <h2 className="tracked mb-6 mt-4 text-xl font-bold">{settings.newsletter.heading}</h2>
          <NewsletterForm source="signup-page" withName />
          <Socials links={settings.socials} className="mt-6" />
        </div>
      </section>
    </>
  )
}
