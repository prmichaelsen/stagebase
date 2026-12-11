/**
 * GhostButton — paper-background secondary button with ink1 border.
 *
 * Used for secondary actions on host flows (e.g. "Skip", "Cancel",
 * "Edit"). Has a 3px shadow by default. full prop makes it full-width.
 *
 * Rules:
 *   - Never the primary action on a screen (use PrimaryButton for that)
 *   - Icons are hand-rolled SVG, never emoji
 */

import type { ButtonHTMLAttributes } from 'react'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  full?: boolean
}

export function GhostButton({ full = false, className = '', children, ...rest }: Props) {
  const cls = [
    'ghost-btn',
    full ? 'ghost-btn--full' : '',
    className,
  ].filter(Boolean).join(' ')

  return (
    <button type="button" className={cls} {...rest}>
      {children}
    </button>
  )
}
