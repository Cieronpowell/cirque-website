// Service worker for the admin app (/admin only, see src/components/admin/AdminAppSetup.tsx).
//
// Like the door scanner's (door-sw.js), it only replaces the browser's error page when there is no
// connection. It never stores admin pages: they hold sales and people's details, and an old copy
// would show the wrong numbers.

// Reloads by itself once the connection is back, checking every 2 seconds in case the first try
// fails while the signal settles. One reload per page, so a slow one isn't cut short.
const OFFLINE_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#000000">
<title>No connection · The Cirque Admin</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-content: center; gap: 16px; padding: 24px;
    box-sizing: border-box; background: #000; color: #fff; text-align: center;
    font-family: system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif; }
  h1 { margin: 0; font-size: 32px; }
  p { margin: 0; font-size: 18px; color: #d4d4d4; }
  button { justify-self: center; border: 0; border-radius: 999px; padding: 14px 28px; font: inherit;
    font-size: 18px; font-weight: 700; background: #9e1b1f; color: #fff; }
</style>
</head>
<body>
<h1>No connection</h1>
<p>The admin needs the internet. Check Wi-Fi or mobile data.</p>
<button type="button" onclick="location.reload()">Try again</button>
<script>let going = false; const go = () => { if (!going) { going = true; location.reload() } }; addEventListener('online', go); setInterval(() => navigator.onLine && go(), 2000)</script>
</body>
</html>`

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_PAGE, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } }),
    ),
  )
})
