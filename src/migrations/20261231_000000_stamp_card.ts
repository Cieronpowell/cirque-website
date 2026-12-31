import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`ticketing_settings\` ADD \`stamp_card_size\` numeric DEFAULT 5;`)
  await db.run(sql`ALTER TABLE \`ticketing_settings\` ADD \`stamp_card_reward\` text;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`ticketing_settings\` DROP COLUMN \`stamp_card_size\`;`)
  await db.run(sql`ALTER TABLE \`ticketing_settings\` DROP COLUMN \`stamp_card_reward\`;`)
}
