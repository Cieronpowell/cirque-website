import { notFound } from 'next/navigation'

import { NightCamera } from '@/components/camera/NightCamera'
import { Prints } from '@/components/camera/Prints'
import { PageHero } from '@/components/PageHero'
import Link from '@/components/SiteLink'
import { cameraOpens, cameraPhase, dateStamp, deletedAfter, developsAt, KEEP_DAYS, SHOTS_PER_ROLL } from '@/lib/camera/rules'
import { countShots, developedShots, findCamera } from '@/lib/camera/service'
import { getClient } from '@/lib/data'
import { formatDate, formatEventDateTime, formatWeekday } from '@/lib/format'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Your camera', robots: { index: false } }

type Props = { params: Promise<{ code: string }> }

/** One ticket's disposable camera: closed until the night, open during it, then its photos. */
export default async function CameraPage({ params }: Props) {
  const { code } = await params
  const payload = await getClient()
  const ticket = await findCamera(payload, code)
  if (!ticket) notFound()
  const { event } = ticket
  const phase = cameraPhase(event)
  const taken = await countShots(payload, ticket.id)
  const shots = phase === 'ready' ? await developedShots(payload, ticket.id) : []
  const readyWhen = `${formatWeekday(developsAt(event).toISOString())} at noon`
  const goneOn = deletedAfter(developsAt(event))
  const card = 'stub bg-cream px-7 py-7 text-stub-ink'
  const heading = 'font-display text-3xl text-circus'
  return (
    <>
      {phase !== 'open' && <PageHero kicker={event.title} title={phase === 'ready' ? 'Your photos' : 'Your camera'} />}
      <section className={`relative z-10 bg-ink px-4 pb-20 md:px-6 ${phase === 'open' ? 'pt-24 md:pt-32' : 'pt-10'}`}>
        <div className={`mx-auto ${phase === 'ready' ? 'max-w-3xl' : 'max-w-md'}`}>
          {phase === 'early' && (
            <div className={card}>
              <h2 className={heading}>{SHOTS_PER_ROLL} shots, one night</h2>
              <p className="mt-3">
                This ticket comes with a disposable camera. It opens <strong>{formatEventDateTime(cameraOpens(event).toISOString())}</strong>, on
                this page.
              </p>
              <p className="mt-3">You won&apos;t see your photos until they develop, {readyWhen}.</p>
            </div>
          )}
          {phase === 'open' && (
            <>
              <h1 className="sr-only">Your camera for {event.title}</h1>
              <NightCamera sendTo={`/tickets/camera/${code}/shots`} taken={taken} stamp={dateStamp(new Date())} readyWhen={readyWhen} />
            </>
          )}
          {phase === 'developing' && (
            <div className={card}>
              <h2 className={heading}>In the darkroom</h2>
              <p className="mt-3">
                {taken ? (
                  <>
                    {taken === 1 ? 'Your photo is' : `Your ${taken} photos are`} developing. Come back <strong>{readyWhen}</strong>.
                  </>
                ) : (
                  'You didn’t take any photos on this camera.'
                )}
              </p>
            </div>
          )}
          {phase === 'ready' &&
            (shots.length ? (
              <>
                {goneOn > new Date() && (
                  <p className="mb-8 text-center">
                    Save the ones you want by <strong>{formatDate(goneOn.toISOString())}</strong>. After that we delete them.
                  </p>
                )}
                <Prints prints={shots.map((s) => ({ id: s.id, url: ownUrl(s.url, code) }))} label={`Your photo from ${event.title}`} save />
              </>
            ) : (
              <p className="text-center">
                {goneOn > new Date() ? 'You didn’t take any photos on this camera.' : `We delete photos ${KEEP_DAYS} days after they develop, so there are none here now.`}
              </p>
            ))}
          {phase === 'ready' && (
            <Link href={`/events/${event.slug}`} className="tracked mt-10 block text-center text-xs text-dust underline">
              See the night&apos;s page
            </Link>
          )}
        </div>
      </section>
    </>
  )
}

/** The file's address, with the ticket code that lets its owner open it. */
const ownUrl = (url: string | null | undefined, code: string) => `${url}${url?.includes('?') ? '&' : '?'}ticket=${code}`
