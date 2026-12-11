/**
 * PageColumn — 720px centered content column.
 *
 * Wraps content in a max-720px centered column for desktop layouts.
 * The top-bar borders (full-width) are outside this wrapper.
 *
 * Usage:
 *   <PageColumn>
 *     <h1>…</h1>
 *     <p>…</p>
 *   </PageColumn>
 */

import type { ReactNode } from 'react'

interface Props {
  children: ReactNode
  className?: string
}

export function PageColumn({ children, className }: Props) {
  return (
    <div className={className ? `page-col ${className}` : 'page-col'}>
      {children}
    </div>
  )
}
