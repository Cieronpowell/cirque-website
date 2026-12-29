import type { Design } from '../types'
import { RingDeck, RingStage } from './parts'
import { RingEventHero } from './RingEventHero'
import { RingHome } from './RingHome'

export default { Home: RingHome, Backdrop: RingStage, Deck: RingDeck, EventHero: RingEventHero } satisfies Design
