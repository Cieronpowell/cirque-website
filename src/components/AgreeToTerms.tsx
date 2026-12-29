import Link from '@/components/SiteLink'

/** The start of the tick-box line at checkout. The link opens a new tab so the order isn't lost. */
export function AgreeToTerms() {
  return (
    <>
      I agree to the{' '}
      <Link href="/terms" target="_blank" aria-label="terms (opens in a new tab)" className="font-bold text-circus underline">
        terms
      </Link>
      :{' '}
    </>
  )
}
