export const THEME_COOKIE = 'payload-theme'

/** True when the person hasn't picked Light or Dark yet in their account settings. */
export const hasNoThemeChoice = (cookie: string) =>
  !cookie.split('; ').some((row) => row === `${THEME_COOKIE}=light` || row === `${THEME_COOKIE}=dark`)
