import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`waitlist\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`event_id\` integer NOT NULL,
  	\`name\` text NOT NULL,
  	\`email\` text NOT NULL,
  	\`email_key\` text NOT NULL,
  	\`status\` text DEFAULT 'unconfirmed' NOT NULL,
  	\`queued_at\` text NOT NULL,
  	\`token\` text NOT NULL,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	FOREIGN KEY (\`event_id\`) REFERENCES \`events\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`waitlist_event_idx\` ON \`waitlist\` (\`event_id\`);`)
  await db.run(sql`CREATE INDEX \`waitlist_email_key_idx\` ON \`waitlist\` (\`email_key\`);`)
  await db.run(sql`CREATE INDEX \`waitlist_status_idx\` ON \`waitlist\` (\`status\`);`)
  await db.run(sql`CREATE INDEX \`waitlist_queued_at_idx\` ON \`waitlist\` (\`queued_at\`);`)
  await db.run(sql`CREATE UNIQUE INDEX \`waitlist_token_idx\` ON \`waitlist\` (\`token\`);`)
  await db.run(sql`CREATE INDEX \`waitlist_updated_at_idx\` ON \`waitlist\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`waitlist_created_at_idx\` ON \`waitlist\` (\`created_at\`);`)
  await db.run(sql`CREATE TABLE \`ticket_offers\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`event_id\` integer NOT NULL,
  	\`ticket_id\` integer NOT NULL,
  	\`seller_order_id\` integer NOT NULL,
  	\`status\` text DEFAULT 'open' NOT NULL,
  	\`price\` numeric NOT NULL,
  	\`payback\` numeric NOT NULL,
  	\`payback_gst\` numeric DEFAULT 0,
  	\`payback_status\` text,
  	\`promised_to_id\` integer,
  	\`promised_until\` text,
  	\`buyer_order_id\` integer,
  	\`sold_at\` text,
  	\`moved_at\` text,
  	\`old_code\` text,
  	\`updated_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	\`created_at\` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
  	FOREIGN KEY (\`event_id\`) REFERENCES \`events\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`ticket_id\`) REFERENCES \`tickets\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`seller_order_id\`) REFERENCES \`orders\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`promised_to_id\`) REFERENCES \`waitlist\`(\`id\`) ON UPDATE no action ON DELETE set null,
  	FOREIGN KEY (\`buyer_order_id\`) REFERENCES \`orders\`(\`id\`) ON UPDATE no action ON DELETE set null
  );
  `)
  await db.run(sql`CREATE INDEX \`ticket_offers_event_idx\` ON \`ticket_offers\` (\`event_id\`);`)
  await db.run(sql`CREATE INDEX \`ticket_offers_ticket_idx\` ON \`ticket_offers\` (\`ticket_id\`);`)
  await db.run(sql`CREATE INDEX \`ticket_offers_seller_order_idx\` ON \`ticket_offers\` (\`seller_order_id\`);`)
  await db.run(sql`CREATE INDEX \`ticket_offers_status_idx\` ON \`ticket_offers\` (\`status\`);`)
  await db.run(sql`CREATE INDEX \`ticket_offers_payback_status_idx\` ON \`ticket_offers\` (\`payback_status\`);`)
  await db.run(sql`CREATE INDEX \`ticket_offers_promised_to_idx\` ON \`ticket_offers\` (\`promised_to_id\`);`)
  await db.run(sql`CREATE INDEX \`ticket_offers_promised_until_idx\` ON \`ticket_offers\` (\`promised_until\`);`)
  await db.run(sql`CREATE INDEX \`ticket_offers_buyer_order_idx\` ON \`ticket_offers\` (\`buyer_order_id\`);`)
  await db.run(sql`CREATE INDEX \`ticket_offers_old_code_idx\` ON \`ticket_offers\` (\`old_code\`);`)
  await db.run(sql`CREATE INDEX \`ticket_offers_updated_at_idx\` ON \`ticket_offers\` (\`updated_at\`);`)
  await db.run(sql`CREATE INDEX \`ticket_offers_created_at_idx\` ON \`ticket_offers\` (\`created_at\`);`)
  await db.run(sql`ALTER TABLE \`orders\` ADD \`pass_on_offer\` numeric;`)
  await db.run(sql`CREATE INDEX \`orders_pass_on_offer_idx\` ON \`orders\` (\`pass_on_offer\`);`)
  // Rebuild the editing-lock table instead of ALTER TABLE ... ADD, so its column order matches what
  // Payload's dev schema push expects (see 20261220_041111_djs). It only holds short-lived locks.
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(sql`CREATE TABLE \`__new_payload_locked_documents_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`events_id\` integer,
  	\`djs_id\` integer,
  	\`venues_id\` integer,
  	\`galleries_id\` integer,
  	\`shots_id\` integer,
  	\`ticket_tiers_id\` integer,
  	\`promo_codes_id\` integer,
  	\`orders_id\` integer,
  	\`tickets_id\` integer,
  	\`merch_orders_id\` integer,
  	\`guests_id\` integer,
  	\`waitlist_id\` integer,
  	\`ticket_offers_id\` integer,
  	\`crews_id\` integer,
  	\`ledger_entries_id\` integer,
  	\`run_sheets_id\` integer,
  	\`money_plans_id\` integer,
  	\`pages_id\` integer,
  	\`team_members_id\` integer,
  	\`merch_id\` integer,
  	\`media_id\` integer,
  	\`alerts_id\` integer,
  	\`contacts_id\` integer,
  	\`subscribers_id\` integer,
  	\`users_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_locked_documents\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`events_id\`) REFERENCES \`events\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`djs_id\`) REFERENCES \`djs\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`venues_id\`) REFERENCES \`venues\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`galleries_id\`) REFERENCES \`galleries\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`shots_id\`) REFERENCES \`shots\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`ticket_tiers_id\`) REFERENCES \`ticket_tiers\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`promo_codes_id\`) REFERENCES \`promo_codes\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`orders_id\`) REFERENCES \`orders\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`tickets_id\`) REFERENCES \`tickets\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`merch_orders_id\`) REFERENCES \`merch_orders\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`guests_id\`) REFERENCES \`guests\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`waitlist_id\`) REFERENCES \`waitlist\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`ticket_offers_id\`) REFERENCES \`ticket_offers\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`crews_id\`) REFERENCES \`crews\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`ledger_entries_id\`) REFERENCES \`ledger_entries\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`run_sheets_id\`) REFERENCES \`run_sheets\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`money_plans_id\`) REFERENCES \`money_plans\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`pages_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`team_members_id\`) REFERENCES \`team_members\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`merch_id\`) REFERENCES \`merch\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`alerts_id\`) REFERENCES \`alerts\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`contacts_id\`) REFERENCES \`contacts\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`subscribers_id\`) REFERENCES \`subscribers\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`INSERT INTO \`__new_payload_locked_documents_rels\`("id", "order", "parent_id", "path", "events_id", "djs_id", "venues_id", "galleries_id", "shots_id", "ticket_tiers_id", "promo_codes_id", "orders_id", "tickets_id", "merch_orders_id", "guests_id", "crews_id", "ledger_entries_id", "run_sheets_id", "money_plans_id", "pages_id", "team_members_id", "merch_id", "media_id", "alerts_id", "contacts_id", "subscribers_id", "users_id") SELECT "id", "order", "parent_id", "path", "events_id", "djs_id", "venues_id", "galleries_id", "shots_id", "ticket_tiers_id", "promo_codes_id", "orders_id", "tickets_id", "merch_orders_id", "guests_id", "crews_id", "ledger_entries_id", "run_sheets_id", "money_plans_id", "pages_id", "team_members_id", "merch_id", "media_id", "alerts_id", "contacts_id", "subscribers_id", "users_id" FROM \`payload_locked_documents_rels\`;`)
  await db.run(sql`DROP TABLE \`payload_locked_documents_rels\`;`)
  await db.run(sql`ALTER TABLE \`__new_payload_locked_documents_rels\` RENAME TO \`payload_locked_documents_rels\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_order_idx\` ON \`payload_locked_documents_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_parent_idx\` ON \`payload_locked_documents_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_path_idx\` ON \`payload_locked_documents_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_events_id_idx\` ON \`payload_locked_documents_rels\` (\`events_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_djs_id_idx\` ON \`payload_locked_documents_rels\` (\`djs_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_venues_id_idx\` ON \`payload_locked_documents_rels\` (\`venues_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_galleries_id_idx\` ON \`payload_locked_documents_rels\` (\`galleries_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_shots_id_idx\` ON \`payload_locked_documents_rels\` (\`shots_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_ticket_tiers_id_idx\` ON \`payload_locked_documents_rels\` (\`ticket_tiers_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_promo_codes_id_idx\` ON \`payload_locked_documents_rels\` (\`promo_codes_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_orders_id_idx\` ON \`payload_locked_documents_rels\` (\`orders_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_tickets_id_idx\` ON \`payload_locked_documents_rels\` (\`tickets_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_merch_orders_id_idx\` ON \`payload_locked_documents_rels\` (\`merch_orders_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_guests_id_idx\` ON \`payload_locked_documents_rels\` (\`guests_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_waitlist_id_idx\` ON \`payload_locked_documents_rels\` (\`waitlist_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_ticket_offers_id_idx\` ON \`payload_locked_documents_rels\` (\`ticket_offers_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_crews_id_idx\` ON \`payload_locked_documents_rels\` (\`crews_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_ledger_entries_id_idx\` ON \`payload_locked_documents_rels\` (\`ledger_entries_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_run_sheets_id_idx\` ON \`payload_locked_documents_rels\` (\`run_sheets_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_money_plans_id_idx\` ON \`payload_locked_documents_rels\` (\`money_plans_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_pages_id_idx\` ON \`payload_locked_documents_rels\` (\`pages_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_team_members_id_idx\` ON \`payload_locked_documents_rels\` (\`team_members_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_merch_id_idx\` ON \`payload_locked_documents_rels\` (\`merch_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_media_id_idx\` ON \`payload_locked_documents_rels\` (\`media_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_alerts_id_idx\` ON \`payload_locked_documents_rels\` (\`alerts_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_contacts_id_idx\` ON \`payload_locked_documents_rels\` (\`contacts_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_subscribers_id_idx\` ON \`payload_locked_documents_rels\` (\`subscribers_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_users_id_idx\` ON \`payload_locked_documents_rels\` (\`users_id\`);`)
  await db.run(sql`ALTER TABLE \`ticketing_settings\` ADD \`pass_on_card_fee\` text DEFAULT 'owner' NOT NULL;`)
  await db.run(sql`ALTER TABLE \`ticketing_settings\` ADD \`pass_on_offer_hours\` numeric DEFAULT 12;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(sql`CREATE TABLE \`__new_payload_locked_documents_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`events_id\` integer,
  	\`djs_id\` integer,
  	\`venues_id\` integer,
  	\`galleries_id\` integer,
  	\`shots_id\` integer,
  	\`ticket_tiers_id\` integer,
  	\`promo_codes_id\` integer,
  	\`orders_id\` integer,
  	\`tickets_id\` integer,
  	\`merch_orders_id\` integer,
  	\`guests_id\` integer,
  	\`crews_id\` integer,
  	\`ledger_entries_id\` integer,
  	\`run_sheets_id\` integer,
  	\`money_plans_id\` integer,
  	\`pages_id\` integer,
  	\`team_members_id\` integer,
  	\`merch_id\` integer,
  	\`media_id\` integer,
  	\`alerts_id\` integer,
  	\`contacts_id\` integer,
  	\`subscribers_id\` integer,
  	\`users_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`payload_locked_documents\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`events_id\`) REFERENCES \`events\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`djs_id\`) REFERENCES \`djs\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`venues_id\`) REFERENCES \`venues\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`galleries_id\`) REFERENCES \`galleries\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`shots_id\`) REFERENCES \`shots\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`ticket_tiers_id\`) REFERENCES \`ticket_tiers\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`promo_codes_id\`) REFERENCES \`promo_codes\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`orders_id\`) REFERENCES \`orders\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`tickets_id\`) REFERENCES \`tickets\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`merch_orders_id\`) REFERENCES \`merch_orders\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`guests_id\`) REFERENCES \`guests\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`crews_id\`) REFERENCES \`crews\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`ledger_entries_id\`) REFERENCES \`ledger_entries\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`run_sheets_id\`) REFERENCES \`run_sheets\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`money_plans_id\`) REFERENCES \`money_plans\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`pages_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`team_members_id\`) REFERENCES \`team_members\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`merch_id\`) REFERENCES \`merch\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`media_id\`) REFERENCES \`media\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`alerts_id\`) REFERENCES \`alerts\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`contacts_id\`) REFERENCES \`contacts\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`subscribers_id\`) REFERENCES \`subscribers\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`users_id\`) REFERENCES \`users\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`INSERT INTO \`__new_payload_locked_documents_rels\`("id", "order", "parent_id", "path", "events_id", "djs_id", "venues_id", "galleries_id", "shots_id", "ticket_tiers_id", "promo_codes_id", "orders_id", "tickets_id", "merch_orders_id", "guests_id", "crews_id", "ledger_entries_id", "run_sheets_id", "money_plans_id", "pages_id", "team_members_id", "merch_id", "media_id", "alerts_id", "contacts_id", "subscribers_id", "users_id") SELECT "id", "order", "parent_id", "path", "events_id", "djs_id", "venues_id", "galleries_id", "shots_id", "ticket_tiers_id", "promo_codes_id", "orders_id", "tickets_id", "merch_orders_id", "guests_id", "crews_id", "ledger_entries_id", "run_sheets_id", "money_plans_id", "pages_id", "team_members_id", "merch_id", "media_id", "alerts_id", "contacts_id", "subscribers_id", "users_id" FROM \`payload_locked_documents_rels\`;`)
  await db.run(sql`DROP TABLE \`payload_locked_documents_rels\`;`)
  await db.run(sql`ALTER TABLE \`__new_payload_locked_documents_rels\` RENAME TO \`payload_locked_documents_rels\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_order_idx\` ON \`payload_locked_documents_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_parent_idx\` ON \`payload_locked_documents_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_path_idx\` ON \`payload_locked_documents_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_events_id_idx\` ON \`payload_locked_documents_rels\` (\`events_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_djs_id_idx\` ON \`payload_locked_documents_rels\` (\`djs_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_venues_id_idx\` ON \`payload_locked_documents_rels\` (\`venues_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_galleries_id_idx\` ON \`payload_locked_documents_rels\` (\`galleries_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_shots_id_idx\` ON \`payload_locked_documents_rels\` (\`shots_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_ticket_tiers_id_idx\` ON \`payload_locked_documents_rels\` (\`ticket_tiers_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_promo_codes_id_idx\` ON \`payload_locked_documents_rels\` (\`promo_codes_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_orders_id_idx\` ON \`payload_locked_documents_rels\` (\`orders_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_tickets_id_idx\` ON \`payload_locked_documents_rels\` (\`tickets_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_merch_orders_id_idx\` ON \`payload_locked_documents_rels\` (\`merch_orders_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_guests_id_idx\` ON \`payload_locked_documents_rels\` (\`guests_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_crews_id_idx\` ON \`payload_locked_documents_rels\` (\`crews_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_ledger_entries_id_idx\` ON \`payload_locked_documents_rels\` (\`ledger_entries_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_run_sheets_id_idx\` ON \`payload_locked_documents_rels\` (\`run_sheets_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_money_plans_id_idx\` ON \`payload_locked_documents_rels\` (\`money_plans_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_pages_id_idx\` ON \`payload_locked_documents_rels\` (\`pages_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_team_members_id_idx\` ON \`payload_locked_documents_rels\` (\`team_members_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_merch_id_idx\` ON \`payload_locked_documents_rels\` (\`merch_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_media_id_idx\` ON \`payload_locked_documents_rels\` (\`media_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_alerts_id_idx\` ON \`payload_locked_documents_rels\` (\`alerts_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_contacts_id_idx\` ON \`payload_locked_documents_rels\` (\`contacts_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_subscribers_id_idx\` ON \`payload_locked_documents_rels\` (\`subscribers_id\`);`)
  await db.run(sql`CREATE INDEX \`payload_locked_documents_rels_users_id_idx\` ON \`payload_locked_documents_rels\` (\`users_id\`);`)
  await db.run(sql`DROP INDEX \`orders_pass_on_offer_idx\`;`)
  await db.run(sql`ALTER TABLE \`orders\` DROP COLUMN \`pass_on_offer\`;`)
  await db.run(sql`ALTER TABLE \`ticketing_settings\` DROP COLUMN \`pass_on_card_fee\`;`)
  await db.run(sql`ALTER TABLE \`ticketing_settings\` DROP COLUMN \`pass_on_offer_hours\`;`)
  // Last: the editing-lock table and orders point at these until they've been changed above.
  await db.run(sql`DROP TABLE \`ticket_offers\`;`)
  await db.run(sql`DROP TABLE \`waitlist\`;`)
}
