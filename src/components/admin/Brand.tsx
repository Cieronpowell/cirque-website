/** The Cirque wordmark for the admin login screen. */
export function AdminLogo() {
  return (
    <div className="cirque-logo" role="img" aria-label="The Cirque Whistler">
      <span className="cirque-logo__name">The Cirque</span>
      <span className="cirque-logo__sub">Whistler · Team area</span>
    </div>
  )
}

/** Small mark shown at the top of the admin menu. */
export function AdminIcon() {
  return (
    <span className="cirque-icon" role="img" aria-label="The Cirque">
      C
    </span>
  )
}
