export const LESS_MOTION_COOKIE = 'cirque-less-motion'

/**
 * Runs in the browser before anything shows. The server can't see a device's reduced motion setting,
 * so this keeps it in a cookie, and loads the page again when the server answered without knowing.
 * Written as text because it goes straight into the page: it can't use anything outside itself.
 *
 * It goes in the page's <head>, so nothing of the design shows or runs first. It reloads only once the cookie has really changed, so
 * refused cookies can't make it loop. If the setting changes while someone is on another page, the
 * design's Backdrop stays until the next load, to not lose a half-filled form. Pages are never cached;
 * if that changes, this cookie has to be part of the cache key.
 */
export const LESS_MOTION_SCRIPT = `(function () {
  try {
    var asks = window.matchMedia('(prefers-reduced-motion: reduce)')
    var known = function () { return /(^|; )${LESS_MOTION_COOKIE}=1/.test(document.cookie) }
    var tell = function () {
      if (asks.matches === known()) return false
      document.cookie = '${LESS_MOTION_COOKIE}=1; path=/; samesite=lax; max-age=' + (asks.matches ? 31536000 : 0) + (location.protocol === 'https:' ? '; secure' : '')
      return asks.matches === known()
    }
    if (tell()) location.reload()
    asks.addEventListener('change', function () { if (tell() && location.pathname === '/') location.reload() })
  } catch (e) {}
})()`
