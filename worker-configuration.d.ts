interface Env {
  DB: D1Database
  KV: KVNamespace
  ASSETS: Fetcher
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  BROWSER?: any  // Cloudflare Browser Rendering binding — opaque puppeteer launcher
  GATEWAY_TOKEN?: string
  CHAT_ENABLED?: string
  MONTHLY_SPEND_CAP_USD?: string
  TURNSTILE_SECRET?: string
}
