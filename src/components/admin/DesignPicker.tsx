'use client'

import { useField } from '@payloadcms/ui'

import { DEFAULT_DESIGN, designPreview, DESIGNS, isDesignKey, type DesignKey } from '@/designs/list'

/** The Homepage design page: a picture of each design to pick from, saved with the page's own Save button. */
export function DesignPicker({ path = 'design', readOnly }: { path?: string; readOnly?: boolean }) {
  const { value, setValue, initialValue, disabled } = useField<DesignKey | null>({ path })
  const picked = isDesignKey(value) ? value : DEFAULT_DESIGN
  const live = isDesignKey(initialValue) ? initialValue : DEFAULT_DESIGN

  return (
    <fieldset className="cirque-designs">
      <legend>Homepage design</legend>
      {(Object.keys(DESIGNS) as DesignKey[]).map((key) => (
        <label key={key} className="cirque-designs__card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={designPreview(key)} alt="" width={800} height={500} loading="lazy" />
          <span className="cirque-designs__name">
            <input
              type="radio"
              name={path}
              value={key}
              aria-labelledby={`design-${key}`}
              aria-describedby={`design-${key}-about`}
              checked={picked === key}
              disabled={disabled || readOnly}
              onChange={() => setValue(key)}
            />
            <strong id={`design-${key}`}>{DESIGNS[key].label}</strong>
            {live === key && <span className="cirque-designs__live">Live now</span>}
          </span>
          <span className="cirque-muted" id={`design-${key}-about`}>
            {DESIGNS[key].description}
          </span>
        </label>
      ))}
      <p className="cirque-muted">New designs are built in code. Once one is added, it shows up here to pick.</p>
    </fieldset>
  )
}
