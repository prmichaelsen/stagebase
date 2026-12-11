/**
 * Modal — centered overlay modal.
 *
 * Fixed position, centered vertically and horizontally, with an ink1
 * border and 6px shadow. Used for confirmation dialogs and informational
 * modals in host flows (e.g. "Do Better" guidance modal).
 *
 * Closes on Escape key. Does not close on scrim click (use explicit
 * buttons — avoids accidental dismissal of destructive confirmations).
 *
 * Rules:
 *   - title is required; children is the modal body
 *   - onClose must wire to a "Cancel" or "Close" button in children
 *   - Icons are hand-rolled SVG, never emoji
 *   - Body scrolls if content exceeds 90vh
 */

import { useEffect, type ReactNode } from 'react'
import { IconButton, IcoClose } from './IconButton'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
}

export function Modal({ title, onClose, children }: Props) {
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
      <div className="modal-scrim" aria-hidden="true" />
      <div
        className="modal-box"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-box__head">
          <h3 className="modal-box__title" data-t={title}>{title}</h3>
          <IconButton size="sm" onClick={onClose} aria-label="Close">
            <IcoClose />
          </IconButton>
        </div>
        <div className="modal-box__body">
          {children}
        </div>
      </div>
    </>
  )
}
