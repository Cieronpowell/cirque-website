import { formatDate } from '@/lib/format'
import type { LegalPage as LegalDetails } from '@/payload-types'
import { PageHero } from './PageHero'
import { RichText } from './RichText'

type Props = {
  title: string
  details: Pick<LegalDetails, 'legalName' | 'mailingAddress' | 'privacyOfficer' | 'email' | 'updatedOn'>
  content: unknown
  /** Short sections after the main text, such as the refund policy. */
  extra?: Array<{ heading: string; text: string }>
}

/** The Privacy and Terms pages: the text from the admin, then who to contact. */
export function LegalPage({ title, details, content, extra = [] }: Props) {
  const contact = [
    ['Business name', details.legalName],
    ['Privacy officer', details.privacyOfficer],
    ['Mailing address', details.mailingAddress],
  ].filter(([, value]) => value?.trim())
  return (
    <>
      <PageHero title={title} kicker="The Cirque Whistler" intro={details.updatedOn ? `Last updated ${formatDate(details.updatedOn)}` : null} />
      <section className="relative z-10 bg-ink px-4 pb-20 pt-10 md:px-6 md:pt-16">
        <div className="paper mx-auto max-w-3xl space-y-8 px-6 py-10 shadow-2xl md:px-12 md:py-14">
          <RichText data={content} />
          {extra.map(({ heading, text }) => (
            <div key={heading} className="space-y-4 leading-relaxed">
              <h2 className="font-display text-3xl">{heading}</h2>
              <p className="whitespace-pre-line">{text}</p>
            </div>
          ))}
          {(contact.length > 0 || details.email) && (
            <div className="space-y-4 leading-relaxed">
              <h2 className="font-display text-3xl">Contact us</h2>
              <dl className="space-y-3">
                {contact.map(([label, value]) => (
                  <div key={label}>
                    <dt className="font-bold">{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
                {details.email && (
                  <div>
                    <dt className="font-bold">Email</dt>
                    <dd>
                      <a href={`mailto:${details.email}`} className="break-words text-circus underline">
                        {details.email}
                      </a>
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          )}
        </div>
      </section>
    </>
  )
}
