/**
 * Sent with every page and API response (see next.config.ts).
 *
 * The content policy covers framing, plugins, <base> and where forms can post. It doesn't limit
 * scripts: Square's card form and the admin's editors load their own, so a script policy needs
 * testing against live Square first.
 */
export const SECURITY_HEADERS = [
  {
    source: '/:path*',
    headers: [
      {
        key: 'Content-Security-Policy',
        value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'",
      },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      // Browsers ignore this on plain http, so it doesn't affect local development.
      { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
      // The door scanner needs the camera; nothing needs the rest.
      { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
    ],
  },
  // An order link is the only key to its details, so never pass it on to other sites.
  { source: '/tickets/:path*', headers: [{ key: 'Referrer-Policy', value: 'same-origin' }] },
  { source: '/unsubscribe/:path*', headers: [{ key: 'Referrer-Policy', value: 'same-origin' }] },
  { source: '/run/:path*', headers: [{ key: 'Referrer-Policy', value: 'same-origin' }] },
  { source: '/merch/order/:path*', headers: [{ key: 'Referrer-Policy', value: 'same-origin' }] },
]
