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
  NOTIFY_SECRET?: string      // Bearer token for /api/notify-change (optional; skip auth if unset)
  VALIDATOR_NOTIFY_EMAIL?: string  // recipient for blocked-social emails; default hi@stagebase.app
}
