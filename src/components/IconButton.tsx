/**
 * IconButton — 44×44 square icon button with ink1 border.
 *
 * Used for close/back/action icon buttons. Replaces the duplicate
 * .fb-x, .rm-x, .chat-x, .pick-ib patterns with one component.
 *
 * Rules:
 *   - Icons are hand-rolled SVG, never emoji
 *   - size prop: "sm" (40px), "md" (44px, default), "lg" (48px)
 */

import type { ReactNode, ButtonHTMLAttributes } from 'react'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: 'sm' | 'md' | 'lg'
  children: ReactNode
}

export function IconButton({ size = 'md', className = '', children, ...rest }: Props) {
  const cls = [
    'ico-btn',
    size === 'sm' ? 'ico-btn--sm' : '',
    size === 'lg' ? 'ico-btn--lg' : '',
    className,
  ].filter(Boolean).join(' ')

  return (
    <button type="button" className={cls} {...rest}>
      {children}
    </button>
  )
}

/** Canonical close icon (X) for use inside IconButton. */
export function IcoClose() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="3" strokeLinecap="round" aria-hidden="true">
      <path d="M18 6 6 18" /><path d="m6 6 12 12" />
    </svg>
  )
}

/** Canonical back-arrow icon for use inside IconButton. */
export function IcoBack() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m15 18-6-6 6-6" />
    </svg>
  )
}
