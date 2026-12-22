export const MERCH_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'One size'] as const
export type MerchSize = (typeof MERCH_SIZES)[number]

export const isMerchSize = (v: unknown): v is MerchSize => (MERCH_SIZES as readonly unknown[]).includes(v)
