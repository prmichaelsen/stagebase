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
  MANDRILL_API_KEY?: string   // Mandrill (Mailchimp Transactional) — reminder emails + SMS
  SMS_FROM_NUMBER?: string    // E.164 sending number, e.g. +16025550000
  SMS_DAILY_CAP?: string      // max texts per Phoenix day (default 100), whole number
  NOTIFY_SECRET?: string      // Bearer token for /api/notify-change and /api/admin/bsky-test-post; both refuse every request when unset
  BSKY_HANDLE?: string        // @stagebase.app Bluesky handle (not secret)
  BSKY_APP_PASSWORD?: string  // Bluesky app password — wrangler secret, never in git
  REFLECT_INBOX_TOKEN?: string // Bearer token for reflect external-inbox forwarding
  WEBLAB_OVERRIDE_SECRET?: string // HMAC signing secret for weblab override links — wrangler secret, never in git
  MAPBOX_PUBLIC_TOKEN?: string    // Mapbox pk. token restricted to stagebase.app — wrangler secret
}
