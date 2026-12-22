import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-d1-sqlite'

// The brand is "the Cirque", not "Cirque". Updates the About page the seed wrote, in the page and
// its saved versions. Only the seed's exact wording is touched, never text the team wrote.
const RENAMES = [
  { table: 'pages', prefix: '' },
  { table: '_pages_v', prefix: 'version_' },
]
const OLD = { title: 'About Cirque', text: '"Cirque is a Whistler music and events crew.' }
const NEW = { title: 'About the Cirque', text: '"The Cirque is a Whistler music and events crew.' }

async function rename(db: MigrateUpArgs['db'], from: typeof OLD, to: typeof OLD) {
  for (const { table, prefix } of RENAMES) {
    const [title, content] = [sql.identifier(`${prefix}title`), sql.identifier(`${prefix}content`)]
    await db.run(sql`UPDATE ${sql.identifier(table)} SET ${title} = ${to.title} WHERE ${title} = ${from.title}`)
    await db.run(
      sql`UPDATE ${sql.identifier(table)} SET ${content} = replace(${content}, ${from.text}, ${to.text}) WHERE instr(${content}, ${from.text}) > 0`,
    )
  }
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await rename(db, OLD, NEW)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await rename(db, NEW, OLD)
}
