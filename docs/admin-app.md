# The admin app

The admin can be installed like an app: its own icon, full screen, nothing to download from an app
store, and it updates itself with the site. A super admin switches it on under
**People → Features → Admin app** (see [feature-flags.md](feature-flags.md)).

- **iPhone:** open `cirquewhis.com/admin` in Safari, tap Share (it may be behind the ••• button), then
  **Add to Home Screen**. Open it from the home screen and log in once more (the app doesn't share
  Safari's login).
- **Android, or Chrome on a computer:** log in and tap **Install app** on Home.

Home shows these steps until the app is installed or someone taps **Not now**.

## Good to know

- It is separate from the [door scanner app](ticketing.md#the-door-app). Both fit on one phone: the
  admin is the red icon called "Admin", the scanner is the black one called "The Cirque".
- It needs the internet. With no signal it says so, and carries on when the signal is back. Admin
  pages are never saved on the phone, because they hold sales and people's details.
- Home reloads if it was in the background for 30 minutes. Other pages don't, so unsaved changes stay.
- The app covers `/admin` only. The door scanner and the public site open outside it.
- Switching the feature off removes the service worker the next time each person opens the admin.
  An icon already on a home screen stays, and opens the normal admin.

## How it works

| Part | File |
| --- | --- |
| Name, icon, address | `public/admin.webmanifest`, `public/admin-app/` |
| Tags on each admin page, behind the flag | `src/components/admin/AdminApp.tsx` |
| Service worker setup, reload, install tip | `src/components/admin/AdminAppSetup.tsx` |
| "No connection" page | `public/admin-sw.js` |
