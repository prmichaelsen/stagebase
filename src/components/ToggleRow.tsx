/**
 * ToggleRow — a labeled toggle switch row.
 *
 * Used in host flows for on/off settings (e.g. cadence options,
 * skip-date toggles). Renders a label + optional sub-label + toggle.
 *
 * The toggle is an ink1-bordered square (not a rounded pill) to match
 * the risograph print style.
 *
 * Rules:
 *   - onChange receives the new boolean value
 *   - sub prop is optional secondary label text (shown in muted)
 *   - Wrap multiple ToggleRows in a <div className="tog-list">
 */

interface Props {
  label: string
  sub?: string
  checked: boolean
  onChange: (next: boolean) => void
  id?: string
}

export function ToggleRow({ label, sub, checked, onChange, id }: Props) {
  const toggleId = id ?? `tog-${label.toLowerCase().replace(/\s+/g, '-')}`

  return (
    <div className="tog-row">
      <div className="tog-row__label">
        <b id={toggleId}>{label}</b>
        {sub && <span>{sub}</span>}
      </div>
      <button
        type="button"
        role="switch"
        className="tog-switch"
        aria-checked={checked ? 'true' : 'false'}
        aria-labelledby={toggleId}
        onClick={() => onChange(!checked)}
      />
    </div>
  )
}
