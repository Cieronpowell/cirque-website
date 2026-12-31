'use client'

import { useActionState, useState } from 'react'

import { crewAction, type CrewState } from '@/lib/crews/actions'
import { MAX_CREW_NAME, MAX_MEMBER_NAME } from '@/lib/crews/names'
import { crewNames } from '@/lib/crews/pyramid'
import { submitKeepingFields } from '@/lib/keepForm'
import { Pyramid } from './Pyramid'
import { storyPicture } from './storyPicture'

export type PanelCrew = { name: string; link: string; startedIt: boolean; heads: Array<string | null> }
export type Reward = { size: number; text: string } | null

type Props = {
  /** The tickets page this is on. */
  token: string
  crew: PanelCrew | null
  /** How many tickets are on this page, to show what they'd start with. */
  tickets: number
  /** A name to suggest, from the order. */
  buyerFirstName: string
  event: { title: string; when: string; where: string }
  reward: Reward
}

const input = 'mt-1 w-full rounded-sm border-2 border-circus bg-cream/60 px-3 py-2 text-ink placeholder:text-ink/50'
const button = 'tracked w-full rounded-sm bg-circus px-5 py-4 text-sm font-bold text-cream hover:bg-flare disabled:opacity-70'

/** "2 more and your crew gets…", or that they've earned it. */
export function RewardLine({ reward, count, startedIt }: { reward: Reward; count: number; startedIt?: boolean }) {
  if (!reward) return null
  const left = reward.size - count
  if (left > 0) {
    return (
      <p>
        <strong>{left} more</strong> and your crew gets {reward.text}.
      </p>
    )
  }
  return (
    <p>
      <strong>Your crew gets {reward.text}.</strong>{' '}
      {startedIt === undefined ? '' : startedIt ? 'Show this page at the door to claim it.' : 'Whoever started the crew claims it at the door.'}
    </p>
  )
}

/** On a fan's tickets page: start a crew or join one, then share it. */
export function CrewPanel(props: Props) {
  return (
    <section aria-labelledby="crew-heading" data-testid="crew-panel" className="stub bg-cream px-7 py-6 text-stub-ink shadow-xl">
      {props.crew ? <MyCrew {...props} crew={props.crew} /> : <StartCrew {...props} />}
    </section>
  )
}

/** The pyramid on a dark poster, because the acrobats are printed in cream. */
const Stage = ({ count }: { count: number }) => (
  <div className="my-5 bg-[radial-gradient(ellipse_at_50%_60%,#6e1418_0%,#2a0a0c_60%,#0d0909_100%)] px-4 pb-4 pt-5 text-cream">
    <Pyramid count={count} className={`mx-auto w-full ${count < 4 ? 'max-w-32' : 'max-w-56'}`} />
  </div>
)

function StartCrew({ token, tickets, buyerFirstName, reward }: Props) {
  const [state, action, pending] = useActionState<CrewState, FormData>(crewAction, {})
  const [joining, setJoining] = useState(false)
  return (
    <form action={action} onSubmit={submitKeepingFields(action)} aria-label="Your crew">
      <h2 id="crew-heading" className="font-display text-3xl leading-tight text-circus">
        {joining ? 'Join a crew' : 'Bring your crew'}
      </h2>
      <p className="mt-2">
        {joining ? 'Paste the link your friend sent you.' : 'Send friends one link. Everyone who buys through it climbs on your pyramid.'}
      </p>
      {!joining && <Stage count={tickets} />}
      {!joining && reward && (
        <p className="mb-4">
          Get to {reward.size} and your crew gets <strong>{reward.text}</strong>.
        </p>
      )}
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="how" value={joining ? 'join' : 'start'} />
      <div className="mt-4 grid gap-3">
        {joining ? (
          <label key="link" className="block text-sm">
            Crew link
            <input name="link" required autoComplete="off" className={input} />
          </label>
        ) : (
          <label key="name" className="block text-sm">
            Crew name
            <input name="name" required maxLength={MAX_CREW_NAME} autoComplete="off" placeholder="Chalet 14" className={input} />
          </label>
        )}
        <label className="block text-sm">
          What the crew should call you (optional)
          <input name="memberName" maxLength={MAX_MEMBER_NAME} autoComplete="given-name" defaultValue={buyerFirstName} className={input} />
        </label>
      </div>
      <p className="mt-2 text-xs text-sepia">Anyone with the crew link sees this name. Leave it empty to stay a mystery.</p>
      <p role="status" className="min-h-6 pt-1 text-sm text-circus">
        {state.error}
      </p>
      <button type="submit" disabled={pending} className={button}>
        {joining ? 'Join the crew' : 'Start a crew'}
      </button>
      <button type="button" onClick={() => setJoining(!joining)} className="mt-3 w-full py-2 text-sm underline">
        {joining ? 'Start a new crew instead' : 'Got a crew link already?'}
      </button>
    </form>
  )
}

function MyCrew({ crew, event, reward }: Props & { crew: PanelCrew }) {
  const [note, setNote] = useState('')
  const [picture, setPicture] = useState<{ url: string; file: File } | null>(null)
  const count = crew.heads.length
  const names = crewNames(crew.heads)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(crew.link)
      return true
    } catch {
      return false
    }
  }
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ text: `${crew.name} is going to ${event.title}. Get on the pyramid:`, url: crew.link })
        return
      } catch (err) {
        // They closed the share sheet.
        if ((err as Error).name === 'AbortError') return
      }
    }
    setNote((await copy()) ? 'Link copied.' : 'Press and hold the link below to copy it.')
  }
  const makePicture = async () => {
    const file = await storyPicture({ crew: crew.name, heads: crew.heads, event: event.title, when: event.when, where: event.where })
    if (!file) return setNote("Your browser couldn't make the picture.")
    if (picture) URL.revokeObjectURL(picture.url)
    setPicture({ url: URL.createObjectURL(file), file })
  }
  // Its own tap: phones only open the share sheet straight after one, and drawing takes a moment.
  const sharePicture = async (e: React.MouseEvent) => {
    if (!picture || !navigator.canShare?.({ files: [picture.file] })) return
    e.preventDefault()
    const copied = copy()
    try {
      await navigator.share({ files: [picture.file] })
    } catch (err) {
      if ((err as Error).name === 'AbortError') return
      setNote('Press and hold the picture to save it.')
      return
    }
    if (await copied) setNote("Your crew link is copied, ready for Instagram's link sticker.")
  }

  return (
    <>
      <h2 id="crew-heading" className="font-display text-3xl leading-tight text-circus [overflow-wrap:anywhere]">
        {crew.name}
      </h2>
      <p className="mt-1">
        {count} in{names && `: ${names}`}
      </p>
      <Stage count={count} />
      <div className="mb-4 empty:hidden">
        <RewardLine reward={reward} count={count} startedIt={crew.startedIt} />
      </div>
      <button type="button" onClick={share} className={button}>
        Send the crew link
      </button>
      {picture ? (
        <div className="mt-4 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={picture.url} alt={`Story picture: ${crew.name}, ${count} going to ${event.title}`} className="mx-auto w-40 shadow-xl" />
          <a href={picture.url} download="our-crew.png" onClick={sharePicture} className="mt-3 inline-block py-2 text-sm font-bold underline">
            Share or save the picture
          </a>
        </div>
      ) : (
        <button type="button" onClick={makePicture} className="tracked mt-3 w-full rounded-sm border-2 border-circus px-5 py-3 text-sm font-bold text-circus">
          Make a story picture
        </button>
      )}
      <p role="status" className="min-h-6 pt-2 text-sm">
        {note}
      </p>
      <p className="select-all text-xs text-sepia [overflow-wrap:anywhere]">{crew.link}</p>
    </>
  )
}
