// Custom Cloudflare Worker entry for stagebase.app
// Wraps TanStack Start's default entry to expose Cloudflare env
// to server functions via globalThis.__env__.

import serverEntry from '@tanstack/react-start/server-entry'

declare global {
  // Module-scope env set before each request so server functions can read it.
  // Safe in Cloudflare Workers: each request is isolated.
  // eslint-disable-next-line no-var
  var __env__: Env | undefined
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // SSR pages via TanStack Start
    globalThis.__env__ = env
    return serverEntry.fetch(request)
  },
}
