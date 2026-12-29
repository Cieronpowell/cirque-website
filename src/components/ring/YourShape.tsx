'use client'

import { useState, type FormEvent, type ReactNode } from 'react'

import { figureFor } from '@/lib/ring/figure'
import { conductor } from './conductor'
import { borrowPlate } from './scenes'
import { shapePicture } from './shapePicture'

/**
 * Turns whatever is typed in the form inside it into a figure of its own, a note per key. It all
 * happens on the visitor's device; the address only goes anywhere when they send the form.
 */
export function YourShape({ children }: { children: ReactNode }) {
  const [email, setEmail] = useState('')
  const typed = (e: FormEvent<HTMLDivElement>) => {
    const input = e.target as HTMLInputElement
    if (input.name !== 'email') return
    const value = input.value.trim().toLowerCase()
    setEmail(value)
    borrowPlate(value ? { figure: figureFor(value) } : null)
    if (value) conductor.key(value.slice(-1))
  }
  const save = async () => {
    const blob = await shapePicture(figureFor(email))
    if (!blob) return
    const file = new File([blob], 'my-shape-the-cirque.png', { type: 'image/png' })
    // Phones offer Instagram and messages; anywhere else it downloads.
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] }).catch(() => undefined)
      return
    }
    const url = URL.createObjectURL(blob)
    const a = Object.assign(document.createElement('a'), { href: url, download: file.name })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <div onInput={typed}>
      {children}
      {email.length > 2 && (
        <button type="button" onClick={() => void save()} className="tracked mt-2 min-h-11 text-xs font-bold text-circus underline">
          Save your shape as a picture
        </button>
      )}
    </div>
  )
}
