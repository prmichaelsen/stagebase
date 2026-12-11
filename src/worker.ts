// Custom Cloudflare Worker entry for stagebase.app
// Routes /api/* to api-handler.ts; all other requests to TanStack Start SSR.
// Also exports scheduled handler for the daily event-generator cron.

import serverEntry from '@tanstack/react-start/server-entry'
import { handleApi } from './api-handler'
import { runCron } from './cron-handler'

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

    // SSR pages via TanStack Start
    return serverEntry.fetch(request)
  },

  async scheduled(_controller: { scheduledTime: number; cron: string }, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runCron(env))
  },
}
