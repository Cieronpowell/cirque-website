import { designForVisitor } from '@/designs'

export const dynamic = 'force-dynamic'

/** Whichever design is live (src/designs). */
export default async function HomePage() {
  const { Home } = await designForVisitor()
  return <Home />
}
