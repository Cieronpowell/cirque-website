# Uptime check

`https://cirquewhis.com/api/health` answers `200` when the site is up and can read its database, and
`503` when it can't. A service outside Cloudflare opens it every few minutes and tells you when it
stops answering. [Problem alerts](alerts.md) can't do this: a site that is down can't send anything.

It has no feature flag, because switching it off would look like an outage.

## Setting up the monitor (once, after the site is live)

[UptimeRobot](https://uptimerobot.com/free-uptime-monitoring/)'s free plan is enough: it checks every
5 minutes, emails you, and allows business use (checked December 2026).

1. Sign up at [uptimerobot.com](https://uptimerobot.com) with an inbox you read on your phone. Don't use a
   `@cirquewhis.com` address, so the warning doesn't depend on the domain that may be down.
2. **New monitor**, type **HTTP(s)**, URL `https://cirquewhis.com/api/health`, name "The Cirque
   website", every 5 minutes, email alerts on.
3. Optional: install its phone app and turn on push alerts, which are harder to miss on a show night.

The dev site can't be checked this way: Cloudflare Access asks the monitor to log in.

## When it says the site is down

1. Open the site yourself. If it loads, wait for the next check.
2. Look at [cloudflarestatus.com](https://www.cloudflarestatus.com).
3. If it broke right after a release, [roll back](deploy.md#rollback).
