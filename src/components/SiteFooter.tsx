/**
 * SiteFooter — rendered once from __root.tsx, appears on every page.
 * "buy me a coffee • github • weekly roundup • contact • terms • privacy" links.
 */

import { useState } from 'react'
import { ContactSheet } from './ContactSheet'

interface Props {
  onRoundup?: () => void
}

export function SiteFooter({ onRoundup }: Props) {
  const [contactOpen, setContactOpen] = useState(false)

  return (
    <>
      <footer className="site-footer">
        <a href="https://buymeacoffee.com/prmichaelsen" target="_blank" rel="noopener">
          buy me a coffee
        </a>
        {' • '}
        <a href="https://github.com/prmichaelsen/stagebase" target="_blank" rel="noopener">
          github
        </a>
        {' • '}
        {onRoundup && (
          <>
            <button type="button" className="roundup-link" onClick={onRoundup}>
              weekly roundup
            </button>
            {' • '}
          </>
        )}
        <button type="button" className="roundup-link"
                onClick={() => setContactOpen(true)}>
          contact
        </button>
        {' • '}
        <a href="/-/terms">terms</a>
        {' • '}
        <a href="/-/privacy">privacy</a>
      </footer>
      {contactOpen && <ContactSheet onClose={() => setContactOpen(false)} />}
    </>
  )
}
