/**
 * bsky.ts — AT Protocol client for Bluesky.
 *
 * Used by the daily Bluesky post cron job (runBskyDailyPost in
 * cron-handler.ts). Auth via app password stored as a Worker secret.
 *
 * API surface intentionally minimal — only what the daily post needs:
 *   1. createSession  — authenticate → {did, accessJwt}
 *   2. uploadBlob     — upload a PNG → blob ref
 *   3. createPost     — post text + image embed + facets → post URI
 *
 * Post text helpers:
 *   categoryEmoji     — music/comedy/other → trailing emoji after 🎤
 *   buildBskyPost     — build post text + link facets for one event
 *   bskyLinkFacets    — compute UTF-8 byte-offset facets for a URL
 */

const BSKY_API = 'https://bsky.social/xrpc'

export interface BskySession {
  did: string
  accessJwt: string
}

export interface BskyBlobRef {
  $type: 'blob'
  ref: { $link: string }
  mimeType: string
  size: number
}

/** AT Protocol richtext facet (app.bsky.richtext.facet). */
export interface BskyFacet {
  index: { byteStart: number; byteEnd: number }
  features: Array<{ $type: string; uri?: string }>
}

// ── Post text helpers ────────────────────────────────────────────────────────

/**
 * Music-type categories — these get the musical notes emoji (🎶) after 🎤.
 * comedy_mic gets the performing-arts emoji (🎭).
 * Everything else gets nothing.
 */
const MUSIC_CATEGORIES = new Set([
  'music_mic',
  'blues_jam',
  'open_jam',
  'singer_songwriter',
  'jazz_jam',
  'acoustic_night',
])

/**
 * Returns the category-specific emoji to append immediately after 🎤.
 *   music → '🎶'  (U+1F3B6, multiple musical notes)
 *   comedy → '🎭'  (U+1F3AD, performing arts / comedy-tragedy masks)
 *   anything else → ''
 */
export function categoryEmoji(category: string): string {
  if (category === 'comedy_mic') return '🎭'
  if (MUSIC_CATEGORIES.has(category)) return '🎶'
  return ''
}

/**
 * Build the post text and link facets for one Bluesky event post.
 *
 * Template:
 *   "{dayName} in the Valley: {name} at {venue} — {time} 🎤[🎶/🎭] stagebase.app"
 *
 * "stagebase.app" is wrapped in a link facet pointing to https://stagebase.app.
 * The byte offsets account for multi-byte emoji preceding the URL.
 */
export function buildBskyPost(opts: {
  dayName: string
  name: string
  venue: string
  time: string
  category: string
}): { text: string; facets: BskyFacet[] } {
  const { dayName, name, venue, time, category } = opts
  const catEmoji = categoryEmoji(category)
  const text =
    `${dayName} in the Valley: ${name} at ${venue}` +
    `${time ? ' — ' + time : ''} 🎤${catEmoji} stagebase.app`
  const facets = bskyLinkFacets(text, 'stagebase.app', 'https://stagebase.app')
  return { text, facets }
}

/**
 * Find all occurrences of `linkText` in `text` and return AT-Protocol link
 * facets. Uses UTF-8 byte offsets as required by the richtext spec.
 */
export function bskyLinkFacets(
  text: string,
  linkText: string,
  url: string,
): BskyFacet[] {
  const enc = new TextEncoder()
  const textBytes = enc.encode(text)
  const linkBytes = enc.encode(linkText)
  const facets: BskyFacet[] = []

  outer: for (let i = 0; i <= textBytes.length - linkBytes.length; i++) {
    for (let j = 0; j < linkBytes.length; j++) {
      if (textBytes[i + j] !== linkBytes[j]) continue outer
    }
    facets.push({
      index: { byteStart: i, byteEnd: i + linkBytes.length },
      features: [{ $type: 'app.bsky.richtext.facet#link', uri: url }],
    })
  }
  return facets
}

// ── API client ───────────────────────────────────────────────────────────────

/** Authenticate with the Bluesky PDS. Returns did + accessJwt. */
export async function bskyCreateSession(
  handle: string,
  appPassword: string,
): Promise<BskySession> {
  const resp = await fetch(
    `${BSKY_API}/com.atproto.server.createSession`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: handle, password: appPassword }),
    },
  )
  if (!resp.ok) {
    const body = await resp.text()
    throw new Error(`bsky createSession ${resp.status}: ${body.slice(0, 300)}`)
  }
  const data = await resp.json() as { did: string; accessJwt: string }
  return { did: data.did, accessJwt: data.accessJwt }
}

/**
 * Upload a PNG buffer to Bluesky as a blob.
 * Returns the blob ref to embed in a post.
 */
export async function bskyUploadBlob(
  accessJwt: string,
  png: ArrayBuffer,
): Promise<BskyBlobRef> {
  const resp = await fetch(
    `${BSKY_API}/com.atproto.repo.uploadBlob`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessJwt}`,
        'Content-Type': 'image/png',
      },
      body: png,
    },
  )
  if (!resp.ok) {
    const body = await resp.text()
    throw new Error(`bsky uploadBlob ${resp.status}: ${body.slice(0, 300)}`)
  }
  const data = await resp.json() as { blob: BskyBlobRef }
  return data.blob
}

/**
 * Create a Bluesky post with one image embed.
 * Pass optional `facets` to make links/mentions/tags clickable.
 * Returns the post URI (at://did:plc:.../app.bsky.feed.post/...).
 */
export async function bskyCreatePost(
  session: BskySession,
  text: string,
  blobRef: BskyBlobRef,
  altText: string,
  facets?: BskyFacet[],
): Promise<string> {
  const record: Record<string, unknown> = {
    $type: 'app.bsky.feed.post',
    text,
    createdAt: new Date().toISOString(),
    embed: {
      $type: 'app.bsky.embed.images',
      images: [{ image: blobRef, alt: altText }],
    },
    langs: ['en'],
  }
  if (facets && facets.length > 0) {
    record.facets = facets
  }
  const resp = await fetch(
    `${BSKY_API}/com.atproto.repo.createRecord`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.accessJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        repo: session.did,
        collection: 'app.bsky.feed.post',
        record,
      }),
    },
  )
  if (!resp.ok) {
    const body = await resp.text()
    throw new Error(`bsky createRecord ${resp.status}: ${body.slice(0, 300)}`)
  }
  const data = await resp.json() as { uri: string }
  return data.uri
}
