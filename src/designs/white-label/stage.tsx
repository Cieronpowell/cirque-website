'use client'

import dynamic from 'next/dynamic'

/** Its own download, so visitors only get this design's code while it is live. Still drawn on the server. */
export const Turntable = dynamic(() => import('./Turntable').then((m) => m.Turntable))
export const RewindButton = dynamic(() => import('./Turntable').then((m) => m.RewindButton))
