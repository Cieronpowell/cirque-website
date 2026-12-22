'use client'

import { useMemo, useSyncExternalStore } from 'react'

import { CART_KEY, parseCart, type CartLine } from '@/lib/merch/cart'

const EVENT = 'cirque-cart-change'
/** Keeps the cart for this visit when the browser blocks storage (some private modes). */
let memory: string | null = null

function read(): string {
  if (memory !== null) return memory
  try {
    return window.localStorage.getItem(CART_KEY) ?? '[]'
  } catch {
    return '[]'
  }
}

export function saveCart(cart: CartLine[]) {
  const raw = JSON.stringify(cart)
  try {
    window.localStorage.setItem(CART_KEY, raw)
    memory = null
  } catch {
    memory = raw
  }
  window.dispatchEvent(new Event(EVENT))
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  // Another tab changed it.
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

/** The cart, kept in step across the page and other tabs. Null until the browser has loaded it. */
export function useCart(): CartLine[] | null {
  const raw = useSyncExternalStore(subscribe, read, () => null)
  return useMemo(() => (raw === null ? null : parseCart(raw)), [raw])
}
