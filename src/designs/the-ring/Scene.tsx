'use client'

import { useEffect, useRef, type ReactNode } from 'react'

import { addScene, type SceneSpec } from './scenes'

/** A full-height section of the page with its own place on the plate. Put a <Plate /> inside. */
export function Scene({ spec, className = '', label, children }: { spec: SceneSpec; className?: string; label?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => (ref.current ? addScene(ref.current, spec) : undefined), [spec])
  return (
    <section ref={ref} aria-label={label} data-testid="ring-scene" className={`relative z-10 ${className}`}>
      {children}
    </section>
  )
}

/** Holds the space the ring is drawn in, so the page's layout decides where it goes. */
export function Plate({ className = '' }: { className?: string }) {
  return <div aria-hidden data-ring-plate className={`pointer-events-none aspect-square ${className}`} />
}
