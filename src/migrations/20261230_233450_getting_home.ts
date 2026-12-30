import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`getting_home_rides\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`name\` text NOT NULL,
  	\`details\` text,
  	\`phone\` text,
  	\`link\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`getting_home\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`getting_home_rides_order_idx\` ON \`getting_home_rides\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`getting_home_rides_parent_id_idx\` ON \`getting_home_rides\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`getting_home\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`updated_at\` text,
  	\`created_at\` text
  );
  `)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`getting_home_rides\`;`)
  await db.run(sql`DROP TABLE \`getting_home\`;`)
}
