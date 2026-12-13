/**
 * bsky.ts — AT Protocol client for Bluesky.
 *
 * Used by the daily Bluesky post cron job (runBskyDailyPost in
 * cron-handler.ts). Auth via app password stored as a Worker secret.
 *
 * API surface intentionally minimal — only what the daily post needs:
 *   1. createSession  — authenticate → {did, accessJwt}
 *   2. uploadBlob     — upload a PNG → blob ref
 *   3. createPost     — post text + image embed → post URI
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
 * Returns the post URI (at://did:plc:.../app.bsky.feed.post/...).
 */
export async function bskyCreatePost(
  session: BskySession,
  text: string,
  blobRef: BskyBlobRef,
  altText: string,
): Promise<string> {
  const record = {
    $type: 'app.bsky.feed.post',
    text,
    createdAt: new Date().toISOString(),
    embed: {
      $type: 'app.bsky.embed.images',
      images: [{ image: blobRef, alt: altText }],
    },
    langs: ['en'],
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
