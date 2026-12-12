// Custom Cloudflare Worker entry for stagebase.app
// Routes /api/* to api-handler.ts; OG image/render paths to og-handler.ts;
// all other requests to TanStack Start SSR.
// Also exports scheduled handler for the daily event-generator cron.

import serverEntry from '@tanstack/react-start/server-entry'
import { handleApi } from './api-handler'
import { runCron } from './cron-handler'
import { runReminderSweep, runWeeklyRoundupSweep } from './lib/reminders'
import { handleOgRenderPage, handleOgImage } from './og-handler'

declare global {
  // Module-scope env set before each request so server functions can read it.
  // Safe in Cloudflare Workers: each request is isolated.
  // eslint-disable-next-line no-var
  var __env__: Env | undefined
}

// ---------------------------------------------------------------------------
// Permanent 301 redirects — old page paths → /-/ equivalents.
// These run before the router so crawlers, shared links, OG images, and
// emails sent before the rename all keep working. Never remove.
// ---------------------------------------------------------------------------

const PAGE_REDIRECT_MAP: Array<[RegExp, (m: RegExpMatchArray) => string]> = [
  // /e/:seriesId → /-/e/:seriesId
  [/^\/e\/([^/?#]+)(.*)$/, m => `/-/e/${m[1]}${m[2]}`],
  // /list → /-/list
  [/^\/list(\?.*)?$/, m => `/-/list${m[1] ?? ''}`],
  // /terms → /-/terms
  [/^\/terms(\?.*)?$/, m => `/-/terms${m[1] ?? ''}`],
  // /privacy → /-/privacy
  [/^\/privacy(\?.*)?$/, m => `/-/privacy${m[1] ?? ''}`],
  // /host/signin → /-/host/signin
  [/^\/host\/signin(.*)$/, m => `/-/host/signin${m[1]}`],
  // /host/:seriesId/schedule → /-/host/:seriesId/schedule
  [/^\/host\/([^/?#]+)\/schedule(.*)$/, m => `/-/host/${m[1]}/schedule${m[2]}`],
  // /host/:seriesId/skip-dates → /-/host/:seriesId/skip-dates
  [/^\/host\/([^/?#]+)\/skip-dates(.*)$/, m => `/-/host/${m[1]}/skip-dates${m[2]}`],
  // /host/:claimId → /-/host/:claimId (must come after more-specific /host/* patterns)
  [/^\/host\/([^/?#]+)(.*)$/, m => `/-/host/${m[1]}${m[2]}`],
]

function legacyRedirect(pathname: string, search: string): string | null {
  const full = pathname + search
  for (const [re, fn] of PAGE_REDIRECT_MAP) {
    const m = full.match(re)
    if (m) return fn(m)
  }
  return null
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    globalThis.__env__ = env

    const url = new URL(request.url)

    // Route API requests to the edge handler (no TanStack involved)
    if (url.pathname.startsWith('/api/')) {
      return handleApi(request, url, env, ctx)
    }

    // OG render pages (screenshotted by Browser Rendering; served before TanStack)
    if (url.pathname.startsWith('/og-render/')) {
      const r = await handleOgRenderPage(url, env)
      if (r) return r
    }

    // OG image endpoints (/og/e/:seriesId — Browser Rendering + KV cache)
    if (url.pathname.startsWith('/og/')) {
      const r = await handleOgImage(request, url, env, ctx)
      if (r) return r
    }

    // Permanent redirects: old page paths → /-/ equivalents.
    // Run before TanStack so the 301 is served at the edge.
    const dest = legacyRedirect(url.pathname, url.search)
    if (dest) {
      return new Response(null, {
        status: 301,
        headers: { Location: dest },
      })
    }

    // Event-id redirect: /-/e/ev_xxx or /-/e/evt_xxx → /-/e/<series_id>
    // Chat refs used to carry event ids; this ensures old links and cached
    // chat history still resolve. The canonical URL always uses the series id.
    const evMatch = url.pathname.match(/^\/-\/e\/(ev_[^/?#]+|evt_[^/?#]+)$/)
    if (evMatch) {
      try {
        const row = await env.DB.prepare('SELECT series_id FROM events WHERE id = ?')
          .bind(evMatch[1]).first<{ series_id: string | null }>()
        if (row?.series_id) {
          return new Response(null, {
            status: 301,
            headers: { Location: `/-/e/${row.series_id}${url.search}` },
          })
        }
      } catch {
        // DB unavailable — fall through to TanStack (will show not-found)
      }
    }

    // SSR pages via TanStack Start
    return serverEntry.fetch(request)
  },

  async scheduled(controller: { scheduledTime: number; cron: string }, env: Env, ctx: ExecutionContext): Promise<void> {
    if (controller.cron === '*/15 * * * *') {
      // 15-minute cron: reminder sweep only (fast)
      ctx.waitUntil(runReminderSweep(env))
    } else {
      // Daily cron: full pipeline (event generation, validation, cleanup, reminders)
      // On Sundays (day 0), also send weekly roundup emails.
      const utcDay = new Date(controller.scheduledTime).getUTCDay()
      ctx.waitUntil(
        runCron(env).then(() => {
          if (utcDay === 0) return runWeeklyRoundupSweep(env)
        }),
      )
    }
  },
}
