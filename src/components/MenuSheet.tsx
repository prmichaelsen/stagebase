/**
 * MenuSheet — navigation bottom sheet (phone only).
 *
 * Opened by the hamburger button in the header. Holds the main
 * site links plus the theme toggle (which moves here on phone
 * so the header can stay uncluttered).
 *
 * Rules:
 *   - Icons are hand-rolled SVG, never emoji
 *   - Light and dark both render correctly per the palette
 */

import { BottomSheet } from './BottomSheet'
import { IcoMonitor, IcoSun, IcoMoon } from './icons'

interface Props {
  theme: 'system' | 'light' | 'dark'
  onTheme: (t: 'system' | 'light' | 'dark') => void
  onSuggest: () => void
  onRoundup: () => void
  onContact: () => void
  onClose: () => void
}

// Hand-rolled SVG paths — copied verbatim from the stagebase-menu mock source.
const ICON: Record<string, string> = {
  list:    '<circle cx="12" cy="12" r="10"/><path d="M8 12h8"/><path d="M12 8v8"/>',
  tell:    '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 7v6"/><path d="M9 10h6"/>',
  roundup: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  contact: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
}

function NavIcon({ name }: { name: string }) {
  return (
    <svg
      viewBox="0 0 24 24" width={22} height={22}
      fill="none" stroke="currentColor" strokeWidth="2.6"
      strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICON[name] }}
    />
  )
}

// Bluesky butterfly — fill mark, no Lucide brand icon.
function BskyIcon() {
  return (
    <svg viewBox="0 0 24 24" width={22} height={22} fill="currentColor" aria-hidden="true">
      <path d="M5.2 3.6C7.6 5.4 10.2 9 11.2 11.1c0 0 .4.8.8.8s.8-.8.8-.8c1-2.1 3.6-5.7 6-7.5 1.7-1.3 4.5-2.3 4.5.9 0 .6-.4 5.3-.6 6-.7 2.6-3.3 3.2-5.6 2.8 4 .7 5 3 2.8 5.2-4.2 4.3-6-1.1-6.5-2.5l-.2-.5-.2.5c-.5 1.4-2.3 6.8-6.5 2.5-2.2-2.2-1.2-4.5 2.8-5.2-2.3.4-4.9-.2-5.6-2.8C1.1 9.8.7 5.1.7 4.5c0-3.2 2.8-2.2 4.5-.9z" />
    </svg>
  )
}

export function MenuSheet({ theme, onTheme, onSuggest, onRoundup, onContact, onClose }: Props) {
  return (
    <BottomSheet title="Menu" onClose={onClose}>
      <nav className="menu-nav">
        <a href="/-/list" className="menu-nav-row" onClick={onClose}>
          <span className="menu-nav-ico"><NavIcon name="list" /></span>
          List a mic
        </a>

        <button type="button" className="menu-nav-row"
          onClick={() => { onSuggest(); onClose() }}>
          <span className="menu-nav-ico"><NavIcon name="tell" /></span>
          Tell us about a mic
        </button>

        <button type="button" className="menu-nav-row"
          onClick={() => { onRoundup(); onClose() }}>
          <span className="menu-nav-ico"><NavIcon name="roundup" /></span>
          Weekly roundup
        </button>

        <button type="button" className="menu-nav-row"
          onClick={() => { onContact(); onClose() }}>
          <span className="menu-nav-ico"><NavIcon name="contact" /></span>
          Contact
        </button>

        <a
          href="https://bsky.app/profile/stagebase.app"
          target="_blank" rel="noopener"
          className="menu-nav-row"
        >
          <span className="menu-nav-ico"><BskyIcon /></span>
          Bluesky
          <span className="menu-nav-bsky-handle">@stagebase.app</span>
        </a>
      </nav>

      <div className="menu-theme-label">Theme</div>

      <div className="theme menu-theme-row" role="group" aria-label="Theme">
        {(['system', 'light', 'dark'] as const).map(v => (
          <button
            key={v} type="button" data-v={v}
            aria-pressed={theme === v}
            aria-label={`${v} theme`}
            onClick={() => onTheme(v)}
          >
            {v === 'system' ? <IcoMonitor /> : v === 'light' ? <IcoSun /> : <IcoMoon />}
            <span>{v === 'system' ? 'System' : v === 'light' ? 'Light' : 'Dark'}</span>
          </button>
        ))}
      </div>
    </BottomSheet>
  )
}
