'use client'

import dynamic from 'next/dynamic'

// Their own downloads, so visitors only get this design's code while it is live. Still drawn on the server.
export const RingStage = dynamic(() => import('./RingStage').then((m) => m.RingStage))
export const RingDeck = dynamic(() => import('./RingDeck').then((m) => m.RingDeck))
export const Scene = dynamic(() => import('./Scene').then((m) => m.Scene))
export const Plate = dynamic(() => import('./Scene').then((m) => m.Plate))
export const NameWall = dynamic(() => import('./NameWall').then((m) => m.NameWall))
export const YourShape = dynamic(() => import('./YourShape').then((m) => m.YourShape))
