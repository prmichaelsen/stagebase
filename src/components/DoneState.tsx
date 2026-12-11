/**
 * DoneState — centered success state.
 *
 * Shows a filled check circle (ink1 background, 56×56px, 4px offset
 * shadow), an uppercase title, a muted body paragraph, and an actions
 * slot for one or two buttons. Used as the final state inside a sheet
 * or as a standalone page section.
 *
 * Rules:
 *   - Icons are hand-rolled SVG, never emoji
 *   - Light and dark both render correctly per the palette
 *
 * @param title    Required. Displayed large and uppercase.
 * @param message  Optional. Muted body text shown below the title.
 * @param children Optional. Action buttons (PrimaryButton, GhostButton, etc.)
 */

import { type ReactNode } from 'react'

interface Props {
  title: string
  message?: string
  children?: ReactNode
}

function IcoCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

export function DoneState({ title, message, children }: Props) {
  return (
    <div className="done-state">
      <div className="done-state__ok" aria-hidden="true">
        <IcoCheck />
      </div>
      <h3 className="done-state__title">{title}</h3>
      {message && <p className="done-state__msg">{message}</p>}
      {children && (
        <div className="done-state__actions">{children}</div>
      )}
    </div>
  )
}
