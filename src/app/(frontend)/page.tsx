import { ClassicHome } from '@/components/ClassicHome'
import { RingHome } from '@/components/ring/RingHome'
import { soundSiteOn } from '@/lib/data'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  return (await soundSiteOn()) ? <RingHome /> : <ClassicHome />
}
