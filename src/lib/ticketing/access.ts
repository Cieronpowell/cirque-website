import type { Access } from 'payload'

/** Signed-in staff only. Fans never touch these collections through the API. */
export const staffOnly: Access = ({ req }) => Boolean(req.user)
