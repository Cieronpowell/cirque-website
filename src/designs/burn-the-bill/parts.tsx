'use client'

import dynamic from 'next/dynamic'

// Their own downloads, so visitors only get this design's code while it is live. Still drawn on the server.
export const Shell = dynamic(() => import('./Shell').then((m) => m.Shell))
export const BurnStage = dynamic(() => import('./BurnStage').then((m) => m.BurnStage))
export const StretchList = dynamic(() => import('./StretchList').then((m) => m.StretchList))
export const Stretched = dynamic(() => import('./StretchList').then((m) => m.Stretched))
