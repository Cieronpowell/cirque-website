import { startTransition, type FormEvent } from 'react'

/**
 * Sends a form to a server action without React's automatic reset, which empties the fields even
 * when the action comes back with an error. Pass the action to `<form action>` too, so the form
 * still works before the page's JavaScript has loaded.
 */
export const submitKeepingFields = (action: (data: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault()
  const data = new FormData(e.currentTarget)
  startTransition(() => action(data))
}
