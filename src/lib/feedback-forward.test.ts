import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  forwardFeedbackToReflect,
  runFeedbackForwardSweep,
  forwardSubmissionToReflect,
  runSubmissionForwardSweep,
  type FeedbackForwardRow,
  type ListingSubmissionRow,
} from './feedback-forward'

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeRow(overrides: Partial<FeedbackForwardRow> = {}): FeedbackForwardRow {
  return {
    id: 'fb_test001',
    kind: 'correction',
    series_id: 's_abc',
    reasons: '["wrong_time"]',
    body: 'The time is off by an hour.',
    has_contact_email: 0,
    created_at: 1734000000,
    ...overrides,
  }
}

/** Build a minimal D1 mock. */
function makeDb(opts: {
  seriesName?: string | null
  markForwardedCalled?: { count: number }
} = {}) {
  const { seriesName = 'Test Open Mic', markForwardedCalled } = opts

  return {
    prepare(sql: string) {
      return {
        bind(..._args: unknown[]) {
          return {
            first: async () => {
              if (sql.includes('SELECT name FROM series')) {
                return seriesName != null ? { name: seriesName } : null
              }
              return null
            },
            run: async () => {
              if (markForwardedCalled) markForwardedCalled.count++
              return { meta: { changes: 1 } }
            },
            all: async () => ({ results: [] }),
          }
        },
      }
    },
  } as unknown as D1Database
}

function makeEnv(overrides: Partial<Env> = {}): Env {
  return {
    DB: makeDb(),
    KV: {} as KVNamespace,
    ASSETS: {} as Fetcher,
    REFLECT_INBOX_TOKEN: 'test-token',
    ...overrides,
  } as unknown as Env
}

// ── forwardFeedbackToReflect ──────────────────────────────────────────────────

describe('forwardFeedbackToReflect', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('sets forwarded_at on 200', async () => {
    const marked = { count: 0 }
    const env = makeEnv({ DB: makeDb({ markForwardedCalled: marked }) })

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('{}', { status: 200 }),
    )

    await forwardFeedbackToReflect(env, makeRow())
    expect(marked.count).toBe(1)
  })

  it('does not set forwarded_at on 500', async () => {
    const marked = { count: 0 }
    const env = makeEnv({ DB: makeDb({ markForwardedCalled: marked }) })

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('error', { status: 500 }),
    )

    await forwardFeedbackToReflect(env, makeRow())
    expect(marked.count).toBe(0)
  })

  it('does not set forwarded_at when fetch throws (timeout/network error)', async () => {
    const marked = { count: 0 }
    const env = makeEnv({ DB: makeDb({ markForwardedCalled: marked }) })

    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('network error'))

    await forwardFeedbackToReflect(env, makeRow())
    expect(marked.count).toBe(0)
  })

  it('resolves without throwing when fetch throws (visitor response unaffected)', async () => {
    const env = makeEnv()
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('timeout'))

    // Must not throw — this is used inside waitUntil
    await expect(forwardFeedbackToReflect(env, makeRow())).resolves.toBeUndefined()
  })

  it('does not include email in the fetch payload', async () => {
    const env = makeEnv()
    let sentBody: Record<string, unknown> | null = null

    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(
      async (_url, init) => {
        sentBody = JSON.parse(init?.body as string) as Record<string, unknown>
        return new Response('{}', { status: 200 })
      },
    )

    // Even if has_contact_email is 1, the email field must not be in the payload
    await forwardFeedbackToReflect(env, makeRow({ has_contact_email: 1 }))

    expect(sentBody).not.toBeNull()
    expect(Object.keys(sentBody!)).not.toContain('email')
    expect(sentBody!.has_contact_email).toBe(true)
  })

  it('sends the correct payload shape', async () => {
    const env = makeEnv({
      DB: makeDb({ seriesName: 'Hot City Open Mic' }),
    })
    let sentBody: Record<string, unknown> | null = null

    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(
      async (_url, init) => {
        sentBody = JSON.parse(init?.body as string) as Record<string, unknown>
        return new Response('{}', { status: 200 })
      },
    )

    const row = makeRow({
      id: 'fb_abcdef',
      kind: 'suggestion',
      series_id: 's_xyz',
      reasons: '["missing_info","wrong_time"]',
    })
    await forwardFeedbackToReflect(env, row)

    expect(sentBody).toMatchObject({
      source: 'stagebase.app',
      feedback_id: 'fb_abcdef',
      kind: 'suggestion',
      series_id: 's_xyz',
      series_name: 'Hot City Open Mic',
      has_contact_email: false,
    })
    expect(Array.isArray(sentBody!.reasons)).toBe(true)
    expect(typeof sentBody!.created_at).toBe('string') // ISO 8601
  })

  it('skips when REFLECT_INBOX_TOKEN is not set', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const env = makeEnv({ REFLECT_INBOX_TOKEN: undefined })

    await forwardFeedbackToReflect(env, makeRow())
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('sends Bearer token in Authorization header', async () => {
    const env = makeEnv({ REFLECT_INBOX_TOKEN: 'my-secret-token' })
    let authHeader = ''

    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(
      async (_url, init) => {
        authHeader = (init?.headers as Record<string, string>)['Authorization'] ?? ''
        return new Response('{}', { status: 200 })
      },
    )

    await forwardFeedbackToReflect(env, makeRow())
    expect(authHeader).toBe('Bearer my-secret-token')
  })
})

// ── runFeedbackForwardSweep ───────────────────────────────────────────────────

describe('runFeedbackForwardSweep', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('skips when REFLECT_INBOX_TOKEN is not set', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const env = makeEnv({ REFLECT_INBOX_TOKEN: undefined })

    await runFeedbackForwardSweep(env)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('calls forwardFeedbackToReflect for each unforwarded row', async () => {
    const rows: FeedbackForwardRow[] = [
      makeRow({ id: 'fb_one' }),
      makeRow({ id: 'fb_two' }),
    ]

    const db = {
      prepare(_sql: string) {
        return {
          bind(..._args: unknown[]) {
            return {
              all: async () => ({ results: rows }),
              first: async () => null,
              run: async () => ({ meta: { changes: 1 } }),
            }
          },
        }
      },
    } as unknown as D1Database

    const env = makeEnv({ DB: db })

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('{}', { status: 200 }),
    )

    await runFeedbackForwardSweep(env)

    // Two rows → fetch called twice (once per row for the forward)
    // Plus series-name lookups don't call fetch, so exactly 2 times.
    // Note: each forwardFeedbackToReflect calls fetch once + markForwarded DB op.
    // But markForwarded uses DB.prepare().bind().run(), not fetch.
    expect(vi.mocked(globalThis.fetch).mock.calls.length).toBe(2)
  })

  it('does nothing when no rows need forwarding', async () => {
    const db = {
      prepare(_sql: string) {
        return {
          bind(..._args: unknown[]) {
            return { all: async () => ({ results: [] }) }
          },
        }
      },
    } as unknown as D1Database

    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const env = makeEnv({ DB: db })

    await runFeedbackForwardSweep(env)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

// ── forwardSubmissionToReflect ────────────────────────────────────────────────

function makeSubmissionRow(overrides: Partial<ListingSubmissionRow> = {}): ListingSubmissionRow {
  return {
    series_id:     's_test001',
    series_name:   'Test Open Mic',
    venue_name:    'The Venue',
    city:          'Phoenix',
    category:      'comedy',
    rule_json:     null,
    details_text:  'Free | Set: 5 min',
    has_host_email: 1,
    has_host_phone: 0,
    created_at:    1734000000,
    ...overrides,
  }
}

function makeSubmissionDb(opts: { markForwardedCalled?: { count: number } } = {}) {
  const { markForwardedCalled } = opts
  return {
    prepare(_sql: string) {
      return {
        bind(..._args: unknown[]) {
          return {
            run: async () => {
              if (markForwardedCalled) markForwardedCalled.count++
              return { meta: { changes: 1 } }
            },
            all: async () => ({ results: [] }),
            first: async () => null,
          }
        },
      }
    },
  } as unknown as D1Database
}

describe('forwardSubmissionToReflect', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('sets forwarded_at on 200', async () => {
    const marked = { count: 0 }
    const env = makeEnv({ DB: makeSubmissionDb({ markForwardedCalled: marked }) })

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('{}', { status: 200 }),
    )

    await forwardSubmissionToReflect(env, makeSubmissionRow())
    expect(marked.count).toBe(1)
  })

  it('does not set forwarded_at on 500', async () => {
    const marked = { count: 0 }
    const env = makeEnv({ DB: makeSubmissionDb({ markForwardedCalled: marked }) })

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('error', { status: 500 }),
    )

    await forwardSubmissionToReflect(env, makeSubmissionRow())
    expect(marked.count).toBe(0)
  })

  it('does not throw when fetch throws (safe inside waitUntil)', async () => {
    const env = makeEnv({ DB: makeSubmissionDb() })
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('timeout'))

    await expect(
      forwardSubmissionToReflect(env, makeSubmissionRow()),
    ).resolves.toBeUndefined()
  })

  it('does not include host email or phone values in the payload', async () => {
    const env = makeEnv({ DB: makeSubmissionDb() })
    let sentBody: Record<string, unknown> | null = null

    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(
      async (_url, init) => {
        sentBody = JSON.parse(init?.body as string) as Record<string, unknown>
        return new Response('{}', { status: 200 })
      },
    )

    await forwardSubmissionToReflect(env, makeSubmissionRow({ has_host_email: 1, has_host_phone: 1 }))

    expect(sentBody).not.toBeNull()
    // has_host_email/phone are bool flags only — no actual contact values
    expect(Object.keys(sentBody!)).not.toContain('host_email')
    expect(Object.keys(sentBody!)).not.toContain('host_phone')
    expect(sentBody!.has_host_email).toBe(true)
    expect(sentBody!.has_host_phone).toBe(true)
  })

  it('sends the correct payload shape', async () => {
    const env = makeEnv({ DB: makeSubmissionDb() })
    let sentBody: Record<string, unknown> | null = null

    vi.spyOn(globalThis, 'fetch').mockImplementationOnce(
      async (_url, init) => {
        sentBody = JSON.parse(init?.body as string) as Record<string, unknown>
        return new Response('{}', { status: 200 })
      },
    )

    await forwardSubmissionToReflect(env, makeSubmissionRow({
      series_id:  's_abc123',
      series_name: 'Valley Comedy Mic',
      venue_name:  'Copper Blues',
      city:        'Tempe',
      category:    'comedy',
    }))

    expect(sentBody).toMatchObject({
      source:        'stagebase.app',
      type:          'listing_submission',
      submission_id: 's_abc123',
      series_id:     's_abc123',
      series_name:   'Valley Comedy Mic',
      venue_name:    'Copper Blues',
      city:          'Tempe',
      category:      'comedy',
      has_host_email: true, // makeSubmissionRow defaults has_host_email to 1
    })
    expect(typeof sentBody!.created_at).toBe('string')
  })

  it('skips when REFLECT_INBOX_TOKEN is not set', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const env = makeEnv({ REFLECT_INBOX_TOKEN: undefined, DB: makeSubmissionDb() })

    await forwardSubmissionToReflect(env, makeSubmissionRow())
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

// ── runSubmissionForwardSweep ─────────────────────────────────────────────────

describe('runSubmissionForwardSweep', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('skips when REFLECT_INBOX_TOKEN is not set', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const env = makeEnv({ REFLECT_INBOX_TOKEN: undefined })

    await runSubmissionForwardSweep(env)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('calls forwardSubmissionToReflect for each unforwarded row', async () => {
    const rows = [
      {
        series_id: 's_one', series_name: 'Mic One', venue_name: 'V1',
        city: 'Phoenix', category: 'comedy', rule_json: null,
        has_host_email: 1, has_host_phone: 0, created_at: 1734000000,
      },
      {
        series_id: 's_two', series_name: 'Mic Two', venue_name: 'V2',
        city: 'Tempe', category: 'music', rule_json: null,
        has_host_email: 0, has_host_phone: 1, created_at: 1734100000,
      },
    ]

    const db = {
      prepare(_sql: string) {
        return {
          bind(..._args: unknown[]) {
            return {
              all: async () => ({ results: rows }),
              run: async () => ({ meta: { changes: 1 } }),
              first: async () => null,
            }
          },
        }
      },
    } as unknown as D1Database

    const env = makeEnv({ DB: db })

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('{}', { status: 200 }),
    )

    await runSubmissionForwardSweep(env)
    // Two rows → fetch called twice
    expect(vi.mocked(globalThis.fetch).mock.calls.length).toBe(2)
  })

  it('does not forward scout-proposed series (no host_claims row)', async () => {
    // The sweep query uses INNER JOIN host_claims — if host_claims has no row
    // the series is excluded. We simulate this by returning empty results.
    const db = {
      prepare(_sql: string) {
        return {
          bind(..._args: unknown[]) {
            return { all: async () => ({ results: [] }) }
          },
        }
      },
    } as unknown as D1Database

    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const env = makeEnv({ DB: db })

    await runSubmissionForwardSweep(env)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
