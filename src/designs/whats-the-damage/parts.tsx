'use client'

import dynamic from 'next/dynamic'

/** Its own download, so visitors only get this design's code while it is live. */
export const Damage = dynamic(() => import('./Damage').then((m) => m.Damage))
