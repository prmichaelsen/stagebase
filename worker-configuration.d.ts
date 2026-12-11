interface Env {
  DB: D1Database
  KV: KVNamespace
  GATEWAY_TOKEN?: string
  CHAT_ENABLED?: string
  MONTHLY_SPEND_CAP_USD?: string
}
