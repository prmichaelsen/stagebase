/**
 * BottomSheet — generic bottom-sheet primitive.
 *
 * Renders a fixed scrim + panel anchored to the bottom of the screen.
 * Closes on Escape, scrim click, or the close button.
 *
 * Uses the .fb-* CSS classes from styles.css for the shell so the
 * visual matches every other sheet on the site. Extends the shell
 * with an optional step label above the title.
 *
 * Rules:
 *   - Form inputs inside must be >= 16px (iOS autozoom prevention)
 *   - Icons are hand-rolled SVG, never emoji
 *   - Light and dark both render correctly per the palette
 *
 * @param title     Required. Displayed in the sheet header with
 *                  the misprint-shadow effect.
 * @param onClose   Called on Escape, scrim click, or close button.
 * @param children  Sheet body content.
 * @param step      Optional. "Step N of M" label shown above the title.
 * @param sheetClassName  Extra CSS class applied to the .fb-sheet panel.
 */

import { useEffect, useRef, type ReactNode } from 'react'
import { useFocusTrap } from '../lib/useFocusTrap'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  step?: string
  sheetClassName?: string
}

export function BottomSheet({
  title,
  onClose,
  children,
  step,
  sheetClassName,
}: Props) {
  const containerRef = useRef<HTMLElement>(null)
  useFocusTrap(containerRef)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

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
        ref={containerRef}
        className={sheetClassName ? `fb-sheet ${sheetClassName}` : 'fb-sheet'}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="fb-head">
          <div>
            {step && <p className="bs-step">{step}</p>}
            <h3 className="fb-title" data-t={title}>{title}</h3>
          </div>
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
