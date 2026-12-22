import { act, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MenuDrawer } from '@/components/admin/MenuDrawer'

const nav = vi.hoisted(() => ({ navOpen: true, shouldAnimate: true, setNavOpen: vi.fn() }))
vi.mock('@payloadcms/ui', () => ({ useNav: () => nav }))

/** The parts of Payload's page that the menu works with. */
const Admin = () => (
  <>
    <div id="nav-toggler" />
    <div className="template-default" data-testid="dimmed">
      <aside className="nav">
        <MenuDrawer />
        <a href="#djs">DJs</a>
        <div className="nav__link">
          <span>Events</span>
        </div>
        <button type="button">Tickets &amp; sales</button>
        <button type="button" className="nav__mobile-close">
          X
        </button>
      </aside>
      <div className="template-default__wrap" data-testid="page" />
    </div>
  </>
)

let small = true
let resized = () => {}
const screenIs = (isSmall: boolean) => (small = isSmall)

describe('MenuDrawer', () => {
  beforeEach(() => {
    Object.assign(nav, { navOpen: true, shouldAnimate: true, setNavOpen: vi.fn() })
    screenIs(true)
    vi.stubGlobal('matchMedia', () => ({
      matches: small,
      addEventListener: (_: string, onChange: () => void) => (resized = onChange),
      removeEventListener: () => {},
    }))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('closes on the dimmed page, on a link, and on the page already open', () => {
    const { getByTestId, getByText } = render(<Admin />)
    for (const el of [getByTestId('dimmed'), getByText('DJs'), getByText('Events')]) {
      nav.setNavOpen.mockClear()
      fireEvent.click(el)
      expect(nav.setNavOpen).toHaveBeenCalledWith(false)
    }
  })

  it('stays open when a section is folded away', () => {
    const { getByText } = render(<Admin />)
    fireEvent.click(getByText('Tickets & sales'))
    expect(nav.setNavOpen).not.toHaveBeenCalled()
  })

  it('closes on Escape and no other key', () => {
    render(<Admin />)
    fireEvent.keyDown(document, { key: 'a' })
    expect(nav.setNavOpen).not.toHaveBeenCalled()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(nav.setNavOpen).toHaveBeenCalledWith(false)
  })

  it('keeps the focus in the menu while open and frees the page once closed', () => {
    const { getByTestId, getByText, rerender } = render(<Admin />)
    expect(document.activeElement).toBe(getByText('X'))
    expect(getByTestId('page').hasAttribute('inert')).toBe(true)
    nav.navOpen = false
    rerender(<Admin />)
    expect(getByTestId('page').hasAttribute('inert')).toBe(false)
  })

  it('frees the page if the window is widened past the drawer size while the menu is open', () => {
    const { getByTestId } = render(<Admin />)
    expect(getByTestId('page').hasAttribute('inert')).toBe(true)
    screenIs(false)
    act(() => resized())
    expect(getByTestId('page').hasAttribute('inert')).toBe(false)
    fireEvent.click(getByTestId('dimmed'))
    expect(nav.setNavOpen).not.toHaveBeenCalled()
  })

  it.each([
    ['on a computer, where the menu sits beside the page', () => screenIs(false)],
    ['while the page is still loading', () => (nav.shouldAnimate = false)],
  ])('does nothing %s', (_, setUp) => {
    setUp()
    const { getByTestId } = render(<Admin />)
    fireEvent.click(getByTestId('dimmed'))
    expect(nav.setNavOpen).not.toHaveBeenCalled()
    expect(getByTestId('page').hasAttribute('inert')).toBe(false)
  })
})
