/**
 * Every homepage design a super admin can pick under Website → Homepage design. Each key is the name
 * of the design's folder here and in public/designs. How to add or remove one: docs/designs.md.
 */
export const DESIGNS = {
  basic: {
    label: 'Basic site',
    description: 'The original homepage: the bulb-lit sign, what we put on, upcoming nights and residents.',
  },
} as const satisfies Record<string, { label: string; description: string }>

export type DesignKey = keyof typeof DESIGNS

export const DEFAULT_DESIGN: DesignKey = 'basic'

export const isDesignKey = (key: unknown): key is DesignKey => typeof key === 'string' && Object.hasOwn(DESIGNS, key)

export const designPreview = (key: DesignKey) => `/designs/${key}/preview.jpg`
