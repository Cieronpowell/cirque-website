import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

// Galleries are now created once an event has ended (hourly job), not when it's published.
// Remove the empty galleries that were made in advance for events still to come; the job
// recreates them after each night. Galleries that already have photos are kept.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`DELETE FROM \`galleries\`
    WHERE \`event_id\` IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM \`galleries_photos\` p WHERE p.\`_parent_id\` = \`galleries\`.\`id\`)
      AND \`event_id\` IN (
        SELECT e.\`id\` FROM \`events\` e
        WHERE COALESCE(e.\`end_date\`, e.\`date\`) >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-6 hours')
      );`)
}

// Nothing to restore: the removed galleries were empty, and the hourly job creates them again.
export async function down(_args: MigrateDownArgs): Promise<void> {}
