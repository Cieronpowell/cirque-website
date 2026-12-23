import { PageHero } from '@/components/PageHero'
import { UnsubscribeForm } from '@/components/UnsubscribeForm'
import { getClient } from '@/lib/data'
import { findByUnsubscribeToken } from '@/lib/newsletter/unsubscribe'
import { maskEmail } from '@/lib/ticketing/doorSearch'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Unsubscribe', robots: { index: false } }

type Props = { params: Promise<{ token: string }> }

// Not behind the newsletterExport switch: a link in an email that's already out has to keep working.
export default async function UnsubscribePage({ params }: Props) {
  const { token } = await params
  const person = await findByUnsubscribeToken(await getClient(), token)
  return (
    <>
      <PageHero title="Unsubscribe" kicker="Mailing list" />
      <section className="relative z-10 bg-ink px-4 pb-20 pt-10 md:px-6 md:pt-16">
        <div className="stub mx-auto max-w-md bg-cream px-8 py-8 text-stub-ink shadow-2xl md:px-10">
          {person ? (
            // Part of the address only, since newsletters get forwarded.
            <UnsubscribeForm token={token} email={maskEmail(person.email)} alreadyOff={Boolean(person.unsubscribedAt)} />
          ) : (
            <>
              <h2 className="font-display text-3xl leading-tight">This link doesn&apos;t work</h2>
              <p className="mt-3">
                Check that you opened the whole link from the email. If it still doesn&apos;t work, reply to the newsletter
                and we&apos;ll take you off the list.
              </p>
            </>
          )}
        </div>
      </section>
    </>
  )
}
