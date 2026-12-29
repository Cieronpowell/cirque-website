'use client'

import dynamic from 'next/dynamic'

/** Its own download, so visitors only get this design's code while it is live. Still drawn on the server. */
export const NightStage = dynamic(() => import('./NightStage').then((m) => m.NightStage))
