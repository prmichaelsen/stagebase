/**
 * Stepper — minus/plus number stepper.
 *
 * Used in host cadence flows for "Every N weeks/months" inputs.
 * Adjacent – and + buttons with the value centered between them.
 * Optionally shows a unit label to the right.
 *
 * Rules:
 *   - min/max enforce bounds; buttons disable at the limits
 *   - unit label is optional (e.g. "week", "month")
 *   - size "sm" (38px) for compact rows, "md" (44px, default) default
 *   - onChange receives the new numeric value
 */

interface Props {
  value: number
  onChange: (next: number) => void
  min?: number
  max?: number
  unit?: string
  size?: 'sm' | 'md'
}

export function Stepper({ value, onChange, min = 1, max = 99, unit, size = 'md' }: Props) {
  const small = size === 'sm'
  const btnCls = `stepper__btn${small ? ' stepper__btn--sm' : ''}`
  const valCls = `stepper__val${small ? ' stepper__val--sm' : ''}`

  return (
    <div className="stepper">
      <button
        type="button"
        className={btnCls}
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label="Decrease"
      >
        &minus;
      </button>
      <b className={valCls} aria-live="polite">{value}</b>
      <button
        type="button"
        className={btnCls}
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label="Increase"
      >
        +
      </button>
      {unit && <span className="stepper__unit">{value === 1 ? unit : `${unit}s`}</span>}
    </div>
  )
}
