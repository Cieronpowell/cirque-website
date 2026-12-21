// Service worker for the door scanner app (/door only, see src/components/tickets/DoorApp.tsx).
//
// It does one thing: when the phone has no signal, opening the app shows a plain "No connection"
// page instead of the browser's error. It never stores pages or answers ticket checks itself: a
// ticket must be checked with the server, or the same one could get in on two phones.

// The page reloads when the phone says it's back online, or 2 seconds after opening if it
// already is: the first try can fail while the signal is still settling, and no second "online" event
// would come. One reload per page, so a slow one isn't cut short.
const OFFLINE_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#000000">
<title>No connection · The Cirque Door</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-content: center; gap: 16px; padding: 24px;
    box-sizing: border-box; background: #000; color: #fff; text-align: center;
    font-family: system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif; }
  h1 { margin: 0; font-size: 36px; }
  p { margin: 0; font-size: 20px; color: #d4d4d4; }
  button { border: 0; border-radius: 12px; padding: 20px 24px; font: inherit; font-size: 20px;
    font-weight: 700; background: #fff; color: #000; }
</style>
</head>
<body>
<h1>No connection</h1>
<p>Tickets can't be checked without signal. Check Wi-Fi or mobile data.</p>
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
