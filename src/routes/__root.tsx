import { useState } from 'react'
import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import { SiteFooter } from '../components/SiteFooter'
import { ChatPanel } from '../components/ChatPanel'
import { WeeklyRoundupSheet } from '../components/WeeklyRoundupSheet'

import appCss from '../styles.css?url'
import hostCss from '../components/host-components.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'color-scheme', content: 'light dark' },
      { title: 'Stagebase' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'stylesheet', href: hostCss },
      // Favicons
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'icon', href: '/favicon.ico', sizes: '16x16 32x32' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png', sizes: '180x180' },
      { rel: 'icon', href: '/favicon-192.png', type: 'image/png', sizes: '192x192' },
      { rel: 'icon', href: '/favicon-512.png', type: 'image/png', sizes: '512x512' },
      { rel: 'manifest', href: '/site.webmanifest' },
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Archivo+Black&family=Archivo:ital,wght@0,400;0,600;0,800;1,400&display=swap',
      },
      // Cloudflare Turnstile — loaded for feedback forms
      {
        rel: 'preconnect',
        href: 'https://challenges.cloudflare.com',
      },
    ],
    scripts: [
      {
        src: 'https://challenges.cloudflare.com/turnstile/v0/api.js',
        async: true,
        defer: true,
      },
    ],
  }),
  shellComponent: RootDocument,
  component: RootLayout,
})

// Inline no-flash script — sets data-theme and --sb-panel-w before CSS paints.
// Must run synchronously before any stylesheet is applied.
// Splits into two try blocks so a localStorage error in one doesn't block the other.
//
// Panel section: on desktop (innerWidth >= 1024), reads the saved docked state
// and panel width from localStorage, sets --sb-panel-w on <html> so #page-root
// starts with the correct padding-right on first paint, and sets data-panel-docked
// so the CSS panel shell placeholder renders immediately (z-index 490, behind the
// real panel at 500). ChatPanel's mount effect removes data-panel-docked once it
// owns the panel state.
const NO_FLASH_SCRIPT = `(function(){try{var t=localStorage.getItem('stagebase-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;}catch(e){}try{if(window.innerWidth>=1024){var pd=localStorage.getItem('stagebase:panel-docked');var id=pd!==null?pd!=='false':true;if(id){var pw=parseInt(localStorage.getItem('stagebase:panel-w')||'',10);if(isNaN(pw)||pw<320||pw>640)pw=380;document.documentElement.style.setProperty('--sb-panel-w',pw+'px');document.documentElement.setAttribute('data-panel-docked','1');}}}catch(e){}})();`

function RootLayout() {
  const [mobileChatOpen, setMobileChatOpen] = useState(false)
  const [roundupOpen, setRoundupOpen] = useState(false)
  return (
    <>
      {/* page-root: flex column, panel-offset — layout defined in styles.css */}
      <div id="page-root">
        <Outlet />
        <SiteFooter onRoundup={() => setRoundupOpen(true)} />
      </div>
      <ChatPanel
        mobileChatOpen={mobileChatOpen}
        onMobileClose={() => setMobileChatOpen(false)}
        onMobileOpen={() => setMobileChatOpen(true)}
      />
      {roundupOpen && (
        <WeeklyRoundupSheet onClose={() => setRoundupOpen(false)} />
      )}
    </>
  )
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* eslint-disable-next-line react/no-danger */}
        <script dangerouslySetInnerHTML={{ __html: NO_FLASH_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
