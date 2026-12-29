import type { Design } from '../types'
import { BigTopHome } from './BigTopHome'
import { getWorldData } from './data'
import { HouseLights } from './HouseLights'

const Backdrop = async () => <HouseLights data={await getWorldData()} />

export default { Home: BigTopHome, Backdrop } satisfies Design
