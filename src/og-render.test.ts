/**
 * og-render.test.ts
 *
 * Verifies renderEventCard HTML:
 * - Full event name is present in the output (never truncated by CSS alone)
 * - Old max-width:10ch restriction is gone
 * - Font-fit script is present and sets data-ready
 * - Short names work without script intervention
 *
 * Note: actual in-browser font fitting (scrollHeight measurement) is a
 * Browser Rendering concern and cannot be exercised in a pure TS unit test.
 * These tests cover the static HTML contract that makes the fix possible.
 */

import { describe, it, expect } from 'vitest'
import { renderEventCard } from './og-render'

const BASE = {
  category:   'comedy_mic',
  venue_name: 'Copper Blues',
  venue_city: 'Phoenix',
  date:       '2026-12-17',
  start_time: '19:00',
  rrule:      'RRULE:FREQ=WEEKLY;BYDAY=WE',
}

describe('renderEventCard — title visibility', () => {
  it('no max-width:10ch in generated CSS', () => {
    const html = renderEventCard({ ...BASE, name: 'Ugly Sweater Open Mic' })
    expect(html).not.toContain('10ch')
  })

  it('no static -webkit-line-clamp:2 in generated CSS', () => {
    const html = renderEventCard({ ...BASE, name: 'Ugly Sweater Open Mic' })
    // The clamp may appear in the font-fit script fallback (for extreme names),
    // but must NOT appear in the stylesheet block before the body.
    const styleEnd = html.indexOf('</style>')
    const styleBlock = html.slice(0, styleEnd)
    expect(styleBlock).not.toContain('-webkit-line-clamp')
  })

  it('full name present in h1 HTML (CSS handles uppercase, not the markup)', () => {
    const html = renderEventCard({ ...BASE, name: 'Ugly Sweater Open Mic' })
    // text-transform:uppercase is in CSS; the HTML content is original case
    expect(html).toContain('>Ugly Sweater Open Mic<')
  })

  it("Seamus McCaffrey's Open Mic — full name present (apostrophe escaped)", () => {
    const html = renderEventCard({ ...BASE, name: "Seamus McCaffrey's Open Mic" })
    expect(html).toContain("Seamus McCaffrey&#39;s Open Mic")
  })

  it('The Rebel Lounge Open Mic — full name present', () => {
    const html = renderEventCard({ ...BASE, name: 'The Rebel Lounge Open Mic' })
    expect(html).toContain('>The Rebel Lounge Open Mic<')
  })

  it('short name (Pho Cao Open Mic) — present without truncation', () => {
    const html = renderEventCard({ ...BASE, name: 'Pho Cao Open Mic' })
    expect(html).toContain('>Pho Cao Open Mic<')
    expect(html).not.toContain('10ch')
  })

  it('very long name — full name still in h1 (JS handles sizing at render)', () => {
    const longName = 'The Absolutely Most Incredible Weekly Open Mic Night At The Famous Venue'
    const html = renderEventCard({ ...BASE, name: longName })
    expect(html).toContain(longName)
  })
})

describe('renderEventCard — font-fit script', () => {
  it('inline script is present in the body', () => {
    const html = renderEventCard({ ...BASE, name: 'Ugly Sweater Open Mic' })
    expect(html).toContain('<script>')
    expect(html).toContain('document.fonts.ready')
  })

  it('script sets data-ready on documentElement', () => {
    const html = renderEventCard({ ...BASE, name: 'Ugly Sweater Open Mic' })
    expect(html).toContain("dataset.ready='1'")
  })

  it('font-size step-down array covers 84px to 48px', () => {
    const html = renderEventCard({ ...BASE, name: 'Ugly Sweater Open Mic' })
    expect(html).toContain('[84,76,68,60,54,48]')
  })

  it('h1 CSS uses max-height instead of old 10ch cap', () => {
    const html = renderEventCard({ ...BASE, name: 'Ugly Sweater Open Mic' })
    expect(html).toContain('max-height:227px')
  })
})
