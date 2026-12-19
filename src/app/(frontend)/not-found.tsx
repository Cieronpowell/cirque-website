import Link from 'next/link'

import { PageHero } from '@/components/PageHero'

export default function NotFound() {
  return (
    <>
      <PageHero title="Lost in the Tent" intro="That page has run away with the circus." />
      <section className="paper px-6 py-16 text-center">
        <Link href="/" className="tracked font-bold text-circus underline">
          Back to the big top
        </Link>
      </section>
    </>
  )
}
