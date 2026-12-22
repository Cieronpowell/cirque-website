import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`feature_flags_enabled\` (
  	\`order\` integer NOT NULL,
  	\`parent_id\` integer NOT NULL,
  	\`value\` text,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`feature_flags\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`feature_flags_enabled_order_idx\` ON \`feature_flags_enabled\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`feature_flags_enabled_parent_idx\` ON \`feature_flags_enabled\` (\`parent_id\`);`)
  await db.run(sql`CREATE TABLE \`feature_flags\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`updated_at\` text,
  	\`created_at\` text
  );
  `)
  // Someone has to be able to switch features: the first admin login on the site.
  await db.run(
    sql`UPDATE \`users\` SET \`role\` = 'superadmin' WHERE \`id\` = (SELECT MIN(\`id\`) FROM \`users\` WHERE \`role\` = 'admin');`,
  )
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`UPDATE \`users\` SET \`role\` = 'admin' WHERE \`role\` = 'superadmin';`)
  await db.run(sql`DROP TABLE \`feature_flags_enabled\`;`)
  await db.run(sql`DROP TABLE \`feature_flags\`;`)
}
