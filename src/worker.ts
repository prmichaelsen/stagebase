// Custom Cloudflare Worker entry for stagebase.app
// Routes /api/* to api-handler.ts; OG image/render paths to og-handler.ts;
// all other requests to TanStack Start SSR.
// Also exports scheduled handler for the daily event-generator cron.

import serverEntry from '@tanstack/react-start/server-entry'
import { handleApi } from './api-handler'
import { runCron } from './cron-handler'
import { runReminderSweep } from './lib/reminders'
import { handleOgRenderPage, handleOgImage } from './og-handler'

declare global {
  // Module-scope env set before each request so server functions can read it.
  // Safe in Cloudflare Workers: each request is isolated.
  // eslint-disable-next-line no-var
  var __env__: Env | undefined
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

    // SSR pages via TanStack Start
    return serverEntry.fetch(request)
  },

  async scheduled(controller: { scheduledTime: number; cron: string }, env: Env, ctx: ExecutionContext): Promise<void> {
    if (controller.cron === '*/15 * * * *') {
      // 15-minute cron: reminder sweep only (fast)
      ctx.waitUntil(runReminderSweep(env))
    } else {
      // Daily cron: full pipeline (event generation, validation, cleanup, reminders)
      ctx.waitUntil(runCron(env))
    }
  },
}
