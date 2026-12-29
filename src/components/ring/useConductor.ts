import { useSyncExternalStore } from 'react'

import { conductor } from './conductor'

const server = { sound: false, opening: false, night: null } as const

export const useConductor = () => useSyncExternalStore(conductor.subscribe, conductor.snapshot, () => server)
