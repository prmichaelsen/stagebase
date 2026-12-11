/**
 * FeedbackSheet — reusable bottom-sheet shell for feedback forms.
 *
 * Renders a fixed scrim + fixed bottom sheet panel.
 * Closes on Escape, scrim click, or the X button.
 * Used by CorrectionSheet and SuggestionSheet.
 *
 * Rules:
 *   - Form inputs are >= 16px (iOS autozoom prevention)
 *   - Icons are hand-rolled SVG, never emoji
 *   - Light and dark both match the mock
 */

import { useEffect, type ReactNode } from 'react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  /** Extra class applied to the sheet panel (fb-sheet). */
  sheetClassName?: string
}

export function FeedbackSheet({ title, onClose, children, sheetClassName }: Props) {
  // Close on Escape
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  // Trap body scroll while open
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  return (
    <>
      <div
        className="fb-scrim"
        onClick={onClose}
        aria-hidden="true"
      />
      <section
        className={sheetClassName ? `fb-sheet ${sheetClassName}` : 'fb-sheet'}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="fb-head">
          <h3 className="fb-title" data-t={title}>{title}</h3>
          <button
            type="button"
            className="fb-x"
            onClick={onClose}
            aria-label="Close"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="3" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18" /><path d="m6 6 12 12" />
            </svg>
          </button>
        </div>
        {children}
      </section>
    </>
  )
}
