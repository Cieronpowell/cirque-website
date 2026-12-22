'use client'

import { useNav } from '@payloadcms/ui'
import { useEffect } from 'react'

/** Phones and tablets, where phone.scss makes the menu slide over the page. Keep the two in step. */
export const DRAWER_QUERY = '(max-width: 1024px)'

const PAGE = '.template-default__wrap, #nav-toggler'
const TOGGLERS = '.app-header__mobile-nav-toggler, .template-default__nav-toggler'

const isShown = (el: HTMLElement) => el.offsetWidth > 0

/**
 * Makes the admin menu behave like a normal phone menu. Payload only opens and closes it: this
 * adds closing by tapping the dimmed page, a link (even to the page already open) or Escape, and
 * keeps the keyboard and screen readers inside the menu while it covers the page.
 */
export function MenuDrawer() {
  const { navOpen, setNavOpen, shouldAnimate } = useNav()
  // Payload says the menu is open for a moment while a page loads, before it starts animating.
  const isOpen = navOpen && shouldAnimate

  useEffect(() => {
    if (!isOpen || !window.matchMedia(DRAWER_QUERY).matches) return

    const close = () => setNavOpen(false)
    const onClick = ({ target }: MouseEvent) => {
      if (!(target instanceof Element)) return
      // The dimmed area is drawn by .template-default itself, so taps on it land there.
      // Payload draws the link to the current page as a plain .nav__link, not an <a>.
      if (target.matches('.template-default') || target.closest('.nav a, .nav .nav__link')) close()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }

    const page = document.querySelectorAll<HTMLElement>(PAGE)
    page.forEach((el) => el.setAttribute('inert', ''))
    document.querySelector<HTMLElement>('.nav__mobile-close')?.focus({ preventScroll: true })
    document.addEventListener('click', onClick)
    document.addEventListener('keydown', onKeyDown)

    return () => {
      document.removeEventListener('click', onClick)
      document.removeEventListener('keydown', onKeyDown)
      page.forEach((el) => el.removeAttribute('inert'))
      const togglers = [...document.querySelectorAll<HTMLElement>(TOGGLERS)]
      togglers.find(isShown)?.focus({ preventScroll: true })
    }
  }, [isOpen, setNavOpen])

  return null
}
