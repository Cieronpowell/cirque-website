import { sizeLabel, type BackupsOverview, type DatabaseCopy } from '@/lib/backups/overview'

import { BackUpNow } from './BackUpNow'

const DOCS = 'https://github.com/cieronpowell/cirque-website/blob/develop/docs/backups.md'
/** Two weeks of nights. The rest are one tap away. */
const SHOWN = 14

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', ...options })
  return (iso: string) => formatter.format(new Date(iso))
}
const day = format({ year: 'numeric', month: 'short', day: 'numeric' })
const time = format({ hour: 'numeric', minute: '2-digit' })

/** Body of the Backups page, kept apart from the Payload view so it can be tested alone. */
export function BackupsBody({ overview }: { overview: BackupsOverview | null }) {
  return (
    <main className="cirque-backups">
      <header className="cirque-backups__header">
        <div>
          <h1>Backups</h1>
          <p className="cirque-muted">
            Copies of everything on the site: events, orders, tickets, guests, accounts and photos. They are made by
            themselves every night, and new photos are copied within the hour.
          </p>
        </div>
        <BackUpNow />
      </header>
      {overview ? <Copies overview={overview} /> : <Problem text="The backups couldn't be checked. Try again in a minute." />}
      <section className="cirque-card" aria-labelledby="bak-restore">
        <h2 id="bak-restore">If you need to go back</h2>
        <p>
          Restoring replaces everything on the site with an older copy, and loses any sales made since. So it can&apos;t be
          done from here: it is a separate step on GitHub that asks for the copy&apos;s name.
        </p>
        <p>
          <a href={`${DOCS}#restoring-the-database`} target="_blank" rel="noreferrer">
            How to restore a copy
          </a>
        </p>
      </section>
    </main>
  )
}

function Problem({ text }: { text: string }) {
  return (
    <section className="cirque-card cirque-backups__problem" aria-labelledby="bak-health">
      <h2 id="bak-health">Needs a look</h2>
      <strong>{text}</strong>
      <p>
        <a href={`${DOCS}#if-home-says-a-backup-was-missed`} target="_blank" rel="noreferrer">
          What to do
        </a>
      </p>
    </section>
  )
}

function Copies({ overview: { problem, daily, monthly, photos } }: { overview: BackupsOverview }) {
  const newest = daily[0]
  return (
    <>
      {problem ? (
        <Problem text={problem} />
      ) : (
        <section className="cirque-card cirque-backups__good" aria-labelledby="bak-health">
          <h2 id="bak-health">Health</h2>
          <strong>All backed up</strong>
        </section>
      )}

      <div className="cirque-stats">
        <Stat label="Last database copy" value={newest ? day(newest.made) : 'None yet'} note={newest && time(newest.made)} />
        <Stat
          label="Photos and files copied"
          value={photos.files.toLocaleString('en-CA')}
          note={photos.files > 0 ? sizeLabel(photos.bytes) : undefined}
        />
        <Stat
          label="Photos last checked"
          value={photos.checked ? day(photos.checked) : 'Not yet'}
          note={photos.checked ? time(photos.checked) : undefined}
        />
      </div>

      <section className="cirque-card" aria-labelledby="bak-daily">
        <h2 id="bak-daily">Nightly copies</h2>
        <p className="cirque-muted">Each one is kept for 90 days. For the first 30, nobody can delete it.</p>
        <CopyTable label="Nightly copies" copies={daily.slice(0, SHOWN)} />
        {daily.length > SHOWN && (
          <details>
            <summary>Show {daily.length - SHOWN} older</summary>
            <CopyTable label="Older nightly copies" copies={daily.slice(SHOWN)} />
          </details>
        )}
      </section>

      <section className="cirque-card" aria-labelledby="bak-monthly">
        <h2 id="bak-monthly">Monthly copies</h2>
        <p className="cirque-muted">The first copy of each month is kept for 7 years, for tax records.</p>
        <CopyTable label="Monthly copies" copies={monthly} />
      </section>
    </>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="cirque-stat">
      <span className="cirque-stat__label">{label}</span>
      <strong className="cirque-stat__value">{value}</strong>
      {note && <span className="cirque-muted">{note}</span>}
    </div>
  )
}

function CopyTable({ label, copies }: { label: string; copies: DatabaseCopy[] }) {
  if (copies.length === 0) return <p>None yet.</p>
  return (
    <table className="cirque-backups__table" aria-label={label}>
      <thead>
        <tr>
          <th scope="col">Name</th>
          <th scope="col">Made</th>
          <th scope="col">Size</th>
          <th scope="col">Kept until</th>
        </tr>
      </thead>
      <tbody>
        {copies.map((c) => (
          <tr key={c.name}>
            <th scope="row">
              {c.name}
              {c.asked && <span className="cirque-muted">Made with Back up now</span>}
            </th>
            <td>
              {day(c.made)} <span className="cirque-muted">{time(c.made)}</span>
            </td>
            <td>{sizeLabel(c.bytes)}</td>
            <td>{day(c.keptUntil)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
