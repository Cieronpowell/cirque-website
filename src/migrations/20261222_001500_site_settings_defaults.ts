import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-d1-sqlite'

// Data only, no schema change. The site used to swap in these texts when Site settings was blank, so
// they showed on the homepage but not in the admin. This writes them into the blanks of settings that
// were already saved, so nothing on the site changes. Settings never saved get the field defaults.
// The texts are copied here, not imported, so the migration keeps doing the same thing later.
const CARDS = [
  ['Underground Events', 'Intimate shows & takeovers', 'disco', '/events?category=club-nights'],
  ['Summer Series', 'Our summer weekend gatherings', 'tent', '/events?category=festival'],
  ['Guest DJs', 'Touring artists & special guests', 'megaphone', '/events?category=promotions'],
  ['Pop Ups', 'Surprise shows, special projects & more', 'juggler', '/events?category=events'],
]

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`UPDATE \`site_settings\` SET
    \`newsletter_heading\` = COALESCE(NULLIF(\`newsletter_heading\`, ''), 'Stay in the loop'),
    \`newsletter_subheading\` = COALESCE(NULLIF(\`newsletter_subheading\`, ''), 'Events, lineups, promos & more'),
    \`socials_instagram\` = COALESCE(NULLIF(\`socials_instagram\`, ''), 'https://www.instagram.com/thecirquewhis/');`)
  // One statement, so it can't stop halfway: either all four cards are added or none.
  const rows = sql.join(
    CARDS.map(([title, subtitle, icon, link], i) => sql`SELECT ${i + 1} AS n, ${title} AS title, ${subtitle} AS subtitle, ${icon} AS icon, ${link} AS link`),
    sql` UNION ALL `,
  )
  await db.run(sql`INSERT INTO \`site_settings_categories\` (\`_order\`, \`_parent_id\`, \`id\`, \`title\`, \`subtitle\`, \`icon\`, \`link\`)
    SELECT c.n, s.\`id\`, lower(hex(randomblob(12))), c.title, c.subtitle, c.icon, c.link
    FROM \`site_settings\` s CROSS JOIN (${rows}) c
    WHERE NOT EXISTS (SELECT 1 FROM \`site_settings_categories\` x WHERE x.\`_parent_id\` = s.\`id\`);`)
}

// Nothing to undo: older code shows the same texts whether they are saved or not.
export async function down(_: MigrateDownArgs): Promise<void> {}
