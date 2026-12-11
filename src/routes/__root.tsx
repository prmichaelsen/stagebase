import { useState } from 'react'
import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import { SiteFooter } from '../components/SiteFooter'
import { ChatPanel } from '../components/ChatPanel'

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

// Inline no-flash script — sets data-theme before CSS paints.
// Must run synchronously before any stylesheet is applied.
const NO_FLASH_SCRIPT = `(function(){try{var t=localStorage.getItem('stagebase-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;}catch(e){}})();`

function RootLayout() {
  const [mobileChatOpen, setMobileChatOpen] = useState(false)
  return (
    <>
      {/*
        page-root: pads right by --sb-panel-w (set by ChatPanel) so the
        list content stays clear of the docked chat panel on desktop.
        transition duration is set to 0s while the panel is being dragged.
      */}
      <div
        id="page-root"
        style={{
          minHeight: '100dvh',
          display: 'flex',
          flexDirection: 'column',
          paddingRight: 'var(--sb-panel-w, 0px)',
          transition: 'padding-right var(--sb-panel-dur, 0.2s)',
        }}
      >
        <Outlet />
        <SiteFooter />
      </div>
      <ChatPanel
        mobileChatOpen={mobileChatOpen}
        onMobileClose={() => setMobileChatOpen(false)}
        onMobileOpen={() => setMobileChatOpen(true)}
      />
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
