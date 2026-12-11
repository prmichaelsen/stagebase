/**
 * PrimaryButton — full-width primary action button.
 *
 * ink1 background, on1 text, 3px ink1 border. Used for submit actions
 * on sheets and host flows. Replaces .fb-send, .rm-submit, .pick-done.
 *
 * Rules:
 *   - Always full-width in a column layout
 *   - mt prop adds top margin (default true on standalone uses)
 */

import type { ButtonHTMLAttributes } from 'react'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  mt?: boolean
}

export function PrimaryButton({ mt = false, className = '', children, ...rest }: Props) {
  const cls = [
    'pri-btn',
    mt ? 'pri-btn--mt' : '',
    className,
  ].filter(Boolean).join(' ')

  return (
    <button type="submit" className={cls} {...rest}>
      {children}
    </button>
  )
}
