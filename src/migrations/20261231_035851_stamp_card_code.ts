import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`promo_codes\` ADD \`max_tickets\` numeric;`)
  await db.run(sql`ALTER TABLE \`ticketing_settings\` ADD \`stamp_card_promo_percent\` numeric DEFAULT 50;`)
  await db.run(sql`ALTER TABLE \`ticketing_settings\` ADD \`stamp_card_promo_tickets\` numeric DEFAULT 1;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`promo_codes\` DROP COLUMN \`max_tickets\`;`)
  await db.run(sql`ALTER TABLE \`ticketing_settings\` DROP COLUMN \`stamp_card_promo_percent\`;`)
  await db.run(sql`ALTER TABLE \`ticketing_settings\` DROP COLUMN \`stamp_card_promo_tickets\`;`)
}
