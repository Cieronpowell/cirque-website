/**
 * Every homepage design a super admin can pick under Website → Homepage design. Each key is the name
 * of the design's folder here and in public/designs. How to add or remove one: docs/designs.md.
 */
export const DESIGNS = {
  basic: {
    label: 'Basic site',
    description: 'The original homepage: the bulb-lit sign, what we put on, upcoming nights and residents.',
  },
  'last-light': {
    label: 'Last Light to First Chair',
    description:
      'One night in Whistler that moves as fans scroll: sunset, the village, the queue, the floor and first chair, with your next events, residents and photos along the way.',
  },
  'house-lights': {
    label: 'House Lights',
    description:
      'The whole site inside a 3D big top: the curtain opens as fans scroll, bulbs spell out the next date, and every page is a place in the tent. Phones that cannot draw it get a flat version.',
  },
  'white-label': {
    label: 'White Label (CAMUKG)',
    description:
      'For the CAMUKG night on 18 January. The whole homepage on a red vinyl record, with dates and names pressed into the grooves. The lights drop before CAMUKG comes up. No sound.',
  },
  'burn-the-bill': {
    label: 'Burn the Bill',
    description:
      'A wall of full-screen posters, one for each of the next nights. Fans scroll, or press and hold, to burn through to the next one.',
  },
  'the-ring': {
    label: 'The Ring',
    description:
      'A ring of sand that moves to a silent beat and spells out each date. Every night, DJ and email address draws its own shape. It also changes the top of event pages.',
  },
  'whats-the-damage': {
    label: "What's the damage?",
    description:
      'A game: fans swing a mirror ball to smash the sign, the posters of your next nights and the wall, then get a joke bill to send to a friend. The rest of the basic homepage sits below it.',
  },
} as const satisfies Record<string, { label: string; description: string }>

export type DesignKey = keyof typeof DESIGNS

export const DEFAULT_DESIGN: DesignKey = 'basic'

export const isDesignKey = (key: unknown): key is DesignKey => typeof key === 'string' && Object.hasOwn(DESIGNS, key)

export const designPreview = (key: DesignKey) => `/designs/${key}/preview.jpg`
