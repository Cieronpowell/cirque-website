/** What an alert is about. Emails are held back per kind, so one kind can't drown out another. */
export const ALERT_KINDS = [
  { value: 'email', label: 'Email' },
  { value: 'payment', label: 'Payment' },
  { value: 'refund', label: 'Refund' },
  { value: 'webhook', label: 'Square messages' },
  { value: 'job', label: 'Hourly job' },
] as const

export type AlertKind = (typeof ALERT_KINDS)[number]['value']
