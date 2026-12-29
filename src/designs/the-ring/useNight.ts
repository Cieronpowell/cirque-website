import { useSyncExternalStore } from 'react'

import { conductor } from './conductor'

/** The night on show, or null before the first scene. */
export const useNight = () => useSyncExternalStore(conductor.subscribe, conductor.snapshot, () => null)
