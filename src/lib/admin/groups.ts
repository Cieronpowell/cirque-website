/**
 * Admin menu sections, named for the job rather than the data type. The menu shows them in the
 * order their first collection appears in payload.config.ts.
 */
export const GROUPS = {
  events: 'Events & DJs',
  tickets: 'Tickets & sales',
  money: 'Money',
  website: 'Website',
  people: 'People',
} as const
