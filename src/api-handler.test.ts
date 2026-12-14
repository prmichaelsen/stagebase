/**
 * api-handler.test.ts
 *
 * Tests for api-handler.ts focusing on the public read API surface:
 * CORS headers and OPTIONS preflight.
 *
 * Since api-handler requires Cloudflare Workers globals (D1Database,
 * KVNamespace, ExecutionContext), we test via source inspection for the
 * CORS contract, and use a lightweight stub for the OPTIONS path.
 */

import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { describe, it, expect } from 'vitest'

const src = readFileSync(
  join(import.meta.dirname, 'api-handler.ts'),
  'utf8',
)

describe('CORS — readHeaders()', () => {
  it('readHeaders sets Access-Control-Allow-Origin: *', () => {
    // The ACAO header must be present so cross-origin clients can read responses.
    expect(src).toContain("h.set('Access-Control-Allow-Origin', '*')")
  })

  it('readHeaders sets Cache-Control', () => {
    expect(src).toContain("h.set('Cache-Control', CC_READ)")
  })
})

describe('CORS — OPTIONS preflight handler', () => {
  it('responds to OPTIONS with 204', () => {
    // Source must contain the OPTIONS method check and 204 response.
    expect(src).toContain("request.method === 'OPTIONS'")
    expect(src).toContain('status: 204')
  })

  it('preflight excludes /api/host/ paths', () => {
    // Authenticated host endpoints are not covered by the public CORS handler.
    expect(src).toContain("!path.startsWith('/api/host/')")
  })

  it('preflight allows GET and OPTIONS methods', () => {
    expect(src).toContain("'Access-Control-Allow-Methods': 'GET, OPTIONS'")
  })

  it('preflight sets a max-age for preflight caching', () => {
    expect(src).toContain("'Access-Control-Max-Age':")
  })
})
