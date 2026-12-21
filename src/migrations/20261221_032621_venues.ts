import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

import { planVenues, venueKey } from '../lib/venues'

/*
 * Venues become their own records. Each distinct free-text venue on an event (ignoring case and
 * spacing) becomes one venue, and events and their saved versions are linked to it.
 *
 * events and _events_v are changed with ALTER TABLE rather than rebuilt: on D1 foreign keys can't
 * be switched off, so dropping the events table would cascade-delete its tickets, tiers and lineup.
 */

type Row = { id: number; venue: string | null; city: string | null }
type DB = MigrateUpArgs['db']

async function hasColumn(db: DB, table: string, column: string) {
  const cols = await db.all<{ name: string }>(sql`SELECT name FROM pragma_table_info(${table})`)
  return cols.some((c) => c.name === column)
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`venues\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`name\` text NOT NULL,
  	\`slug\` text,
  	\`photo_id\` integer,
  	\`address\` text,
  	\`city\` text DEFAULT 'Whistler, BC',
  	\`capacity\` numeric,
  	\`map_url\` text,
  	\`team_notes_contact\` text,
  	\`team_notes_load_in\` text,
  	\`team_notes_curfew\` text,
  	\`team_notes_notes\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	FOREIGN KEY (\`photo_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`venues_slug_idx\` ON \`venues\` (\`slug\`);`)
  await db.run(sql`CREATE INDEX \`venues_photo_idx\` ON \`venues\` (\`photo_id\`);`)
  await db.run(sql`CREATE INDEX \`venues_updated_at_idx\` ON \`venues\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`venues_created_at_idx\` ON \`venues\` (\`created_at\`);`)
  // A previous down() leaves these columns in place, empty.
  if (!(await hasColumn(db, 'events', 'venue_id')))
    await db.run(
      sql`ALTER TABLE \`events\` ADD \`venue_id\` integer REFERENCES venues(id) ON DELETE set null;`,
    )
  await db.run(sql`CREATE INDEX \`events_venue_idx\` ON \`events\` (\`venue_id\`);`)
  if (!(await hasColumn(db, '_events_v', 'version_venue_id')))
    await db.run(
      sql`ALTER TABLE \`_events_v\` ADD \`version_venue_id\` integer REFERENCES venues(id) ON DELETE set null;`,
    )
  await db.run(
    sql`CREATE INDEX \`_events_v_version_version_venue_idx\` ON \`_events_v\` (\`version_venue_id\`);`,
  )

  // Copy the old text into venue records. Latest drafts count too, so an unpublished venue isn't lost.
  const events = await db.all<Row>(sql`SELECT id, venue, city FROM events ORDER BY id`)
  const versions = await db.all<Row & { latest: number | null }>(
    sql`SELECT id, version_venue AS venue, version_city AS city, latest FROM _events_v ORDER BY id`,
  )
  const ids = new Map<string, number>()
  for (const v of planVenues([...events, ...versions.filter((r) => r.latest)])) {
    const row = await db.get<{ id: number }>(
      sql`INSERT INTO venues (name, slug, city) VALUES (${v.name}, ${v.slug}, ${v.city}) RETURNING id`,
    )
    ids.set(v.key, row.id)
  }
  const idOf = (venue: string | null) => (venue?.trim() ? (ids.get(venueKey(venue)) ?? null) : null)
  for (const e of events) {
    const id = idOf(e.venue)
    if (id) await db.run(sql`UPDATE events SET venue_id = ${id} WHERE id = ${e.id}`)
  }
  for (const v of versions) {
    const id = idOf(v.venue)
    if (id) await db.run(sql`UPDATE _events_v SET version_venue_id = ${id} WHERE id = ${v.id}`)
  }

  await db.run(sql`ALTER TABLE \`events\` DROP COLUMN \`venue\`;`)
  await db.run(sql`ALTER TABLE \`_events_v\` DROP COLUMN \`version_venue\`;`)

  // Rebuild the editing-lock table instead of ALTER TABLE ... ADD, so Payload's dev schema push
  // doesn't fail with "index ... already exists" (see 20261220_041111_djs). It only holds
  // short-lived admin editing locks and nothing references it.
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(sql`CREATE TABLE \`__new_payload_locked_documents_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`events_id\` integer,
  	\`djs_id\` integer,
	\`venues_id\` integer,
  	\`pages_id\` integer,
  	\`galleries_id\` integer,
  	\`merch_id\` integer,
  	\`subscribers_id\` integer,
  	\`media_id\` integer,
  	\`users_id\` integer,
  	\`ticket_tiers_id\` integer,
  	\`promo_codes_id\` integer,
  	\`orders_id\` integer,
  	\`tickets_id\` integer,
  	\`ledger_entries_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_locked_documents\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`events_id\`) REFERENCES \`events\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`djs_id\`) REFERENCES \`djs\`(\`id\`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (\`venues_id\`) REFERENCES \`venues\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`pages_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`galleries_id\`) REFERENCES \`galleries\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`merch_id\`) REFERENCES \`merch\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`subscribers_id\`) REFERENCES \`subscribers\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`ticket_tiers_id\`) REFERENCES \`ticket_tiers\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`promo_codes_id\`) REFERENCES \`promo_codes\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`orders_id\`) REFERENCES \`orders\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`tickets_id\`) REFERENCES \`tickets\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`ledger_entries_id\`) REFERENCES \`ledger_entries\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(
    sql`INSERT INTO \`__new_payload_locked_documents_rels\`("id", "order", "parent_id", "path", "events_id", "djs_id", "pages_id", "galleries_id", "merch_id", "subscribers_id", "media_id", "users_id", "ticket_tiers_id", "promo_codes_id", "orders_id", "tickets_id", "ledger_entries_id") SELECT "id", "order", "parent_id", "path", "events_id", "djs_id", "pages_id", "galleries_id", "merch_id", "subscribers_id", "media_id", "users_id", "ticket_tiers_id", "promo_codes_id", "orders_id", "tickets_id", "ledger_entries_id" FROM \`payload_locked_documents_rels\`;`,
  )
  await db.run(sql`DROP TABLE \`payload_locked_documents_rels\`;`)
  await db.run(
    sql`ALTER TABLE \`__new_payload_locked_documents_rels\` RENAME TO \`payload_locked_documents_rels\`;`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_order_idx\` ON \`payload_locked_documents_rels\` (\`order\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_parent_idx\` ON \`payload_locked_documents_rels\` (\`parent_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_path_idx\` ON \`payload_locked_documents_rels\` (\`path\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_events_id_idx\` ON \`payload_locked_documents_rels\` (\`events_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_djs_id_idx\` ON \`payload_locked_documents_rels\` (\`djs_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_venues_id_idx\` ON \`payload_locked_documents_rels\` (\`venues_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_pages_id_idx\` ON \`payload_locked_documents_rels\` (\`pages_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_galleries_id_idx\` ON \`payload_locked_documents_rels\` (\`galleries_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_merch_id_idx\` ON \`payload_locked_documents_rels\` (\`merch_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_subscribers_id_idx\` ON \`payload_locked_documents_rels\` (\`subscribers_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_media_id_idx\` ON \`payload_locked_documents_rels\` (\`media_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_users_id_idx\` ON \`payload_locked_documents_rels\` (\`users_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_ticket_tiers_id_idx\` ON \`payload_locked_documents_rels\` (\`ticket_tiers_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_promo_codes_id_idx\` ON \`payload_locked_documents_rels\` (\`promo_codes_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_orders_id_idx\` ON \`payload_locked_documents_rels\` (\`orders_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_tickets_id_idx\` ON \`payload_locked_documents_rels\` (\`tickets_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_ledger_entries_id_idx\` ON \`payload_locked_documents_rels\` (\`ledger_entries_id\`);`,
  )
  await db.run(sql`PRAGMA foreign_keys=ON;`)
}

/*
 * Puts the venue name back as text on events and versions. The venue_id columns stay (empty) because
 * SQLite can't drop a column with a foreign key without rebuilding the table; older code ignores them.
 */
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`events\` ADD \`venue\` text;`)
  await db.run(sql`ALTER TABLE \`_events_v\` ADD \`version_venue\` text;`)
  await db.run(
    sql`UPDATE events SET venue = (SELECT name FROM venues WHERE venues.id = events.venue_id)`,
  )
  await db.run(
    sql`UPDATE _events_v SET version_venue = (SELECT name FROM venues WHERE venues.id = _events_v.version_venue_id)`,
  )
  await db.run(sql`UPDATE events SET venue_id = NULL`)
  await db.run(sql`UPDATE _events_v SET version_venue_id = NULL`)
  await db.run(sql`DROP INDEX IF EXISTS \`events_venue_idx\`;`)
  await db.run(sql`DROP INDEX IF EXISTS \`_events_v_version_version_venue_idx\`;`)
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(sql`CREATE TABLE \`__new_payload_locked_documents_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`events_id\` integer,
  	\`djs_id\` integer,
  	\`pages_id\` integer,
  	\`galleries_id\` integer,
  	\`merch_id\` integer,
  	\`subscribers_id\` integer,
  	\`media_id\` integer,
  	\`users_id\` integer,
  	\`ticket_tiers_id\` integer,
  	\`promo_codes_id\` integer,
  	\`orders_id\` integer,
  	\`tickets_id\` integer,
  	\`ledger_entries_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_locked_documents\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`events_id\`) REFERENCES \`events\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`djs_id\`) REFERENCES \`djs\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`pages_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`galleries_id\`) REFERENCES \`galleries\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`merch_id\`) REFERENCES \`merch\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`subscribers_id\`) REFERENCES \`subscribers\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`ticket_tiers_id\`) REFERENCES \`ticket_tiers\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`promo_codes_id\`) REFERENCES \`promo_codes\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`orders_id\`) REFERENCES \`orders\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`tickets_id\`) REFERENCES \`tickets\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`ledger_entries_id\`) REFERENCES \`ledger_entries\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(
    sql`INSERT INTO \`__new_payload_locked_documents_rels\`("id", "order", "parent_id", "path", "events_id", "djs_id", "pages_id", "galleries_id", "merch_id", "subscribers_id", "media_id", "users_id", "ticket_tiers_id", "promo_codes_id", "orders_id", "tickets_id", "ledger_entries_id") SELECT "id", "order", "parent_id", "path", "events_id", "djs_id", "pages_id", "galleries_id", "merch_id", "subscribers_id", "media_id", "users_id", "ticket_tiers_id", "promo_codes_id", "orders_id", "tickets_id", "ledger_entries_id" FROM \`payload_locked_documents_rels\`;`,
  )
  await db.run(sql`DROP TABLE \`payload_locked_documents_rels\`;`)
  await db.run(
    sql`ALTER TABLE \`__new_payload_locked_documents_rels\` RENAME TO \`payload_locked_documents_rels\`;`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_order_idx\` ON \`payload_locked_documents_rels\` (\`order\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_parent_idx\` ON \`payload_locked_documents_rels\` (\`parent_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_path_idx\` ON \`payload_locked_documents_rels\` (\`path\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_events_id_idx\` ON \`payload_locked_documents_rels\` (\`events_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_djs_id_idx\` ON \`payload_locked_documents_rels\` (\`djs_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_pages_id_idx\` ON \`payload_locked_documents_rels\` (\`pages_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_galleries_id_idx\` ON \`payload_locked_documents_rels\` (\`galleries_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_merch_id_idx\` ON \`payload_locked_documents_rels\` (\`merch_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_subscribers_id_idx\` ON \`payload_locked_documents_rels\` (\`subscribers_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_media_id_idx\` ON \`payload_locked_documents_rels\` (\`media_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_users_id_idx\` ON \`payload_locked_documents_rels\` (\`users_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_ticket_tiers_id_idx\` ON \`payload_locked_documents_rels\` (\`ticket_tiers_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_promo_codes_id_idx\` ON \`payload_locked_documents_rels\` (\`promo_codes_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_orders_id_idx\` ON \`payload_locked_documents_rels\` (\`orders_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_tickets_id_idx\` ON \`payload_locked_documents_rels\` (\`tickets_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`payload_locked_documents_rels_ledger_entries_id_idx\` ON \`payload_locked_documents_rels\` (\`ledger_entries_id\`);`,
  )
  await db.run(sql`PRAGMA foreign_keys=ON;`)
  await db.run(sql`DROP TABLE \`venues\`;`)
}
