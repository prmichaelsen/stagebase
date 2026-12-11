/**
 * reserved-names.ts
 *
 * One canonical list of username-reserved slugs. Future account creation
 * must check this list (case-insensitive) before allowing a username.
 *
 * Usernames may only use [a-z0-9_], so "-" and any dotted file name can
 * never be a valid username — but we include path segments we have ever
 * served for defence-in-depth.
 */

/** All slugs reserved for Stagebase paths or system use. */
export const RESERVED_NAMES: ReadonlySet<string> = new Set([
  // ── Page paths we have ever used ──────────────────────────────────────
  'e',          // event detail: /-/e/:seriesId
  'terms',      // /-/terms
  'privacy',    // /-/privacy
  'list',       // /-/list
  'host',       // /-/host/*
  'api',        // /api/*
  'og',         // /og/*
  'og-render',  // /og-render/*
  'c',          // /-/c/:token (check-in links)
  'ask',        // future ask endpoint
  'signin',     // /-/host/signin
  'login',
  'logout',
  'signup',
  'unsubscribe',
  'review',
  'feedback',
  'favicon',
  'apple-touch-icon',
  'site',
  'static',
  'assets',

  // ── System and email-style names ──────────────────────────────────────
  'admin',
  'administrator',
  'hi',
  'help',
  'support',
  'root',
  'www',
  'mail',
  'stagebase',
  'about',
  'settings',
  'account',
  'me',
  'new',
  'search',
  'user',
  'users',
  'u',
  '-',  // the /-/ prefix itself
])

/**
 * Returns true when a proposed username is reserved and cannot be
 * claimed as a user account.
 *
 * The check is case-insensitive; leading/trailing whitespace is stripped
 * before comparing.
 */
export function isReservedName(slug: string): boolean {
  return RESERVED_NAMES.has(slug.trim().toLowerCase())
}
