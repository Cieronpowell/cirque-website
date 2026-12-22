import { isMerchSize, type MerchSize } from './sizes'

/** The cart lives in the browser. It only holds what and how many: prices always come from the server. */
export type CartLine = { productId: string; size: MerchSize; quantity: number }

export const CART_KEY = 'cirque-cart'
/** The most of one item in one size per order, and the most different lines. */
export const MAX_PER_LINE = 10
export const MAX_LINES = 20

const clamp = (n: number, max = MAX_PER_LINE) => Math.max(0, Math.min(max, MAX_PER_LINE, n))
const same = (a: CartLine, productId: string, size: string) => a.productId === productId && a.size === size

/** Reads a cart from storage or a form. Anything that isn't a proper line is dropped, and repeats are added up. */
export function parseCart(raw: unknown): CartLine[] {
  let data: unknown
  try {
    data = typeof raw === 'string' ? JSON.parse(raw) : raw
  } catch {
    return []
  }
  if (!Array.isArray(data)) return []
  let out: CartLine[] = []
  for (const l of data.slice(0, 100) as Array<Partial<CartLine> | null>) {
    if (!l || typeof l.productId !== 'string' || !/^\d{1,12}$/.test(l.productId) || !isMerchSize(l.size)) continue
    if (!Number.isInteger(l.quantity) || l.quantity! < 1) continue
    out = addLine(out, { productId: l.productId, size: l.size, quantity: l.quantity! })
  }
  return out
}

/** Adds to a line, or starts one. `max` is how many are left. */
export function addLine(cart: CartLine[], line: CartLine, max = MAX_PER_LINE): CartLine[] {
  const have = cart.find((l) => same(l, line.productId, line.size))
  if (have) return setQuantity(cart, line.productId, line.size, clamp(have.quantity + line.quantity, max))
  const quantity = clamp(line.quantity, max)
  return quantity > 0 && cart.length < MAX_LINES ? [...cart, { ...line, quantity }] : cart
}

/** Sets a line's quantity; 0 takes it out. */
export function setQuantity(cart: CartLine[], productId: string, size: string, quantity: number): CartLine[] {
  return cart.flatMap((l) => (same(l, productId, size) ? (clamp(quantity) ? [{ ...l, quantity: clamp(quantity) }] : []) : [l]))
}

export const countItems = (cart: CartLine[]) => cart.reduce((n, l) => n + l.quantity, 0)

export type ShopProduct = {
  id: string
  name: string
  /** cents */
  price: number
  image?: { url: string; alt: string; srcSet?: string } | null
  sizes: Array<{ size: MerchSize; left: number }>
}

/** The cart against what's for sale now: lines that are gone are dropped and the rest cut to what's left. */
export function matchCart(cart: CartLine[], products: ShopProduct[]) {
  let changed = false
  const lines = cart.flatMap((l) => {
    const product = products.find((p) => p.id === l.productId)
    const left = product?.sizes.find((s) => s.size === l.size)?.left ?? 0
    const quantity = clamp(l.quantity, left)
    if (quantity !== l.quantity) changed = true
    return product && quantity > 0 ? [{ product, size: l.size, quantity, left }] : []
  })
  return { lines, changed }
}

export function merchTotals(
  lines: Array<{ price: number; quantity: number }>,
  opts: { shipping: number; gstEnabled: boolean; gstRate: number },
) {
  const subtotal = lines.reduce((n, l) => n + l.price * l.quantity, 0)
  const shipping = subtotal > 0 ? opts.shipping : 0
  const gst = opts.gstEnabled ? Math.round(((subtotal + shipping) * opts.gstRate) / 100) : 0
  return { subtotal, shipping, gst, total: subtotal + shipping + gst }
}
