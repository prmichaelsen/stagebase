/**
 * SiteFooter — rendered once from __root.tsx, appears on every page.
 * "buy me a coffee • github • weekly roundup • terms • privacy" links.
 */

interface Props {
  onRoundup?: () => void
}

export function SiteFooter({ onRoundup }: Props) {
  return (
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
      <a href="/-/terms">terms</a>
      {' • '}
      <a href="/-/privacy">privacy</a>
    </footer>
  )
}
