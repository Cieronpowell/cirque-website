'use client'

import { useTheme } from '@payloadcms/ui'
import { useEffect, type ReactNode } from 'react'

import { hasNoThemeChoice } from '@/lib/admin/theme'

/**
 * Dark unless the person picked Light under Account → Theme. Payload otherwise follows the
 * computer's setting, and Cieron wants the team area dark by default (2026-12-21).
 */
export function DefaultDarkTheme({ children }: { children?: ReactNode }) {
  const { setTheme } = useTheme()
  useEffect(() => {
    if (hasNoThemeChoice(document.cookie)) setTheme('dark')
  }, [setTheme])
  return <>{children}</>
}
