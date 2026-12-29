'use client'

import NextLink from 'next/link'

/**
 * The link for public pages: Next's own, by another name. The admin uses `next/link` from server code
 * too, and Next then points every page at the admin's copy, so fans download the whole admin with it.
 * A file the admin never imports keeps the two apart. ESLint asks for this one.
 */
export default NextLink
