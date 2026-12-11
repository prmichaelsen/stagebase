/**
 * SiteFooter — rendered once from __root.tsx, appears on every page.
 * "buy me a coffee • github • terms • privacy" links.
 */

export function SiteFooter() {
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
      <a href="/-/terms">terms</a>
      {' • '}
      <a href="/-/privacy">privacy</a>
    </footer>
  )
}
