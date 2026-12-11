/**
 * Field — labeled form field wrapper.
 *
 * Renders a label (uppercase, 12px, weight 800) with an optional hint
 * in muted text, then a slot for the input, textarea, or select.
 *
 * Uses .fb-label / .fb-opt CSS from styles.css for the label row
 * (same visual as every other label in sheets). Renders the actual
 * input element as a child so the caller controls its type, value,
 * and event handlers.
 *
 * Rules:
 *   - Inputs inside must be >= 16px (iOS autozoom prevention)
 *   - Icons are hand-rolled SVG, never emoji
 *   - Light and dark both render correctly per the palette
 *
 * @param label     Required. Display text for the label.
 * @param hint      Optional. Shown after the label in muted text.
 * @param required  Optional. Adds a red asterisk to the label.
 * @param children  The form input (input, textarea, or select).
 * @param id        Optional. Used to wire label htmlFor if provided.
 */

import { type ReactNode } from 'react'

interface Props {
  label: string
  hint?: string
  required?: boolean
  children: ReactNode
  id?: string
}

export function Field({ label, hint, required, children, id }: Props) {
  return (
    <div className="field">
      <label className="fb-label" htmlFor={id}>
        {label}
        {hint && <small className="fb-opt">{hint}</small>}
        {required && <span className="fb-req" aria-hidden="true"> *</span>}
      </label>
      {children}
    </div>
  )
}
