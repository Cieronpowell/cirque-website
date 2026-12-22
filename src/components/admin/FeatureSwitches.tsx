'use client'

import { useField } from '@payloadcms/ui'

import { FEATURES, isFeatureKey, type FeatureKey } from '@/lib/featureFlags'

/** The Features page: one switch per feature, saved with the page's own Save button. */
export function FeatureSwitches({ path = 'enabled', readOnly }: { path?: string; readOnly?: boolean }) {
  const { value, setValue, disabled } = useField<FeatureKey[] | null>({ path })
  const on = (value ?? []).filter(isFeatureKey)

  return (
    <fieldset className="cirque-features">
      <legend>Features</legend>
      {(Object.keys(FEATURES) as FeatureKey[]).map((key) => (
        <label key={key} className="cirque-features__row">
          <span>
            <strong id={`feature-${key}`}>{FEATURES[key].label}</strong>
            <span className="cirque-muted" id={`feature-${key}-about`}>
              {FEATURES[key].description}
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            aria-labelledby={`feature-${key}`}
            aria-describedby={`feature-${key}-about`}
            checked={on.includes(key)}
            disabled={disabled || readOnly}
            onChange={(e) => setValue(e.target.checked ? [...on, key] : on.filter((k) => k !== key))}
          />
        </label>
      ))}
    </fieldset>
  )
}
