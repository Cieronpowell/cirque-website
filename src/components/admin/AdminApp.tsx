import type { Payload } from 'payload'
import type { ReactNode } from 'react'

import { AdminAppSetup } from '@/components/admin/AdminAppSetup'
import { isFeatureOn } from '@/lib/featureFlags'

/**
 * Makes the admin installable as an app while the adminApp feature is on. It wraps every admin
 * page (admin.components.providers), as Payload generates the layout. React moves the tags into
 * <head>.
 *
 * It is a separate app from the door scanner: each has its own id, icon and address, so both fit on
 * one phone.
 */
export async function AdminApp({ children, payload }: { children?: ReactNode; payload: Payload }) {
  const on = await isFeatureOn(payload, 'adminApp')
  return (
    <>
      {on && (
        <>
          {/* use-credentials sends the login cookie, which the dev site needs to serve any file. */}
          <link rel="manifest" href="/admin.webmanifest" crossOrigin="use-credentials" />
          <link rel="apple-touch-icon" href="/admin-app/icon-180.png" />
          <meta name="apple-mobile-web-app-title" content="Admin" />
          <meta name="apple-mobile-web-app-status-bar-style" content="black" />
        </>
      )}
      <AdminAppSetup on={on} />
      {children}
    </>
  )
}
