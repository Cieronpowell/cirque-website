import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`media\` ADD \`private\` integer DEFAULT false;`)
  await db.run(sql`CREATE INDEX \`media_private_idx\` ON \`media\` (\`private\`);`)
  // Receipts uploaded before this change were public: lock them too.
  await db.run(
    sql`UPDATE \`media\` SET \`private\` = 1 WHERE \`id\` IN (SELECT \`receipt_id\` FROM \`ledger_entries\` WHERE \`receipt_id\` IS NOT NULL);`,
  )
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP INDEX \`media_private_idx\`;`)
  await db.run(sql`ALTER TABLE \`media\` DROP COLUMN \`private\`;`)
}
