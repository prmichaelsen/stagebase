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
import { renderEventCard, renderDailyCard } from './og-render'
import { renderEventSquareCard } from './og-render-square'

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

// ── renderEventSquareCard ────────────────────────────────────────────────────

const SQ_BASE = {
  name:         'Yucca Tap Room Open Mic',
  category:     'music_mic',
  venue_name:   'Yucca Tap Room',
  venue_city:   'Tempe',
  date:         '2026-12-14',  // Monday
  start_time:   '21:00',
  status:       'confirmed',
  cost_kind:    'free' as const,
  cover_amount: null,
}

describe('renderEventSquareCard — dimensions and structure', () => {
  it('declares 1080x1080 body', () => {
    const html = renderEventSquareCard(SQ_BASE)
    expect(html).toContain('width:1080px')
    expect(html).toContain('height:1080px')
  })

  it('day-name header element present for the event date', () => {
    // SQ_BASE.date = '2026-12-14' which is a Monday
    const html = renderEventSquareCard(SQ_BASE)
    expect(html).toContain('day-hdr')
    expect(html).toContain('MONDAY')
  })

  it('day-name changes with the date (Wednesday check)', () => {
    const html = renderEventSquareCard({ ...SQ_BASE, date: '2026-12-16' }) // Wednesday
    expect(html).toContain('WEDNESDAY')
  })

  it('venue appears directly after event name (before action buttons)', () => {
    const html = renderEventSquareCard(SQ_BASE)
    const nameIdx    = html.indexOf('Yucca Tap Room Open Mic')
    const venueIdx   = html.indexOf('>Yucca Tap Room<')
    const actionsIdx = html.indexOf('ADD TO CALENDAR')
    expect(nameIdx).toBeGreaterThan(-1)
    expect(venueIdx).toBeGreaterThan(nameIdx)
    expect(venueIdx).toBeLessThan(actionsIdx)
  })

  it('category stamp has filled background (not outlined-only)', () => {
    const html = renderEventSquareCard(SQ_BASE)
    // The stamp CSS sets background on .cat, not just a border
    expect(html).toContain('background:var(--ink1)')
    // No border-only outlined badge for the category
    expect(html).not.toContain('border:3px solid var(--ink1);color:var(--ink1)')
  })

  it('event name is present (HTML-escaped as written)', () => {
    const html = renderEventSquareCard(SQ_BASE)
    expect(html).toContain('Yucca Tap Room Open Mic')
  })

  it('venue city is uppercased', () => {
    const html = renderEventSquareCard(SQ_BASE)
    expect(html).toContain('TEMPE')
  })

  it('FREE price label for cost_kind=free', () => {
    const html = renderEventSquareCard(SQ_BASE)
    expect(html).toContain('FREE')
  })

  it('TICKETS label for cost_kind=purchase', () => {
    const html = renderEventSquareCard({ ...SQ_BASE, cost_kind: 'purchase', cover_amount: null })
    expect(html).toContain('TICKETS')
  })

  it('COVER label with amount', () => {
    const html = renderEventSquareCard({ ...SQ_BASE, cost_kind: 'cover', cover_amount: 5 })
    expect(html).toContain('COVER')
    expect(html).toContain('$5')
  })

  it('no price block when cost_kind is null', () => {
    const html = renderEventSquareCard({ ...SQ_BASE, cost_kind: null, cover_amount: null })
    expect(html).not.toContain('class="price"')
  })

  it('confirmed status has confirmed dot class', () => {
    const html = renderEventSquareCard(SQ_BASE)
    expect(html).toContain('sdot confirmed')
    expect(html).toContain('CONFIRMED')
  })

  it('likely status has likely dot class', () => {
    const html = renderEventSquareCard({ ...SQ_BASE, status: 'likely' })
    expect(html).toContain('sdot likely')
    expect(html).toContain('LIKELY')
  })

  it('stagebase.app branding present', () => {
    const html = renderEventSquareCard(SQ_BASE)
    expect(html).toContain('stagebase.app')
  })

  it('font-fit script sets data-ready', () => {
    const html = renderEventSquareCard(SQ_BASE)
    expect(html).toContain("dataset.ready='1'")
  })

  it('ADD TO CALENDAR and REMIND ME action buttons present', () => {
    const html = renderEventSquareCard(SQ_BASE)
    expect(html).toContain('ADD TO CALENDAR')
    expect(html).toContain('REMIND ME')
  })

  it('"Click the link in the post for details!" footer text present', () => {
    const html = renderEventSquareCard(SQ_BASE)
    expect(html).toContain('Click the link in the post for details!')
  })

  it('calendar and bell SVG icons present in action buttons', () => {
    const html = renderEventSquareCard(SQ_BASE)
    // CalendarDays icon has a rect element; Bell icon has a bell path
    expect(html).toContain('<rect x="3" y="4" width="18" height="18"')
    expect(html).toContain('d="M13.73 21a2 2 0 0 1-3.46 0"')
  })
})

// ── renderDailyCard — Phoenix timezone boundary ───────────────────────────────
//
// 2026-12-14 is a Monday. T12:00:00Z (noon UTC) = 5 AM Phoenix, same calendar
// day. Without the Z suffix, `new Date(d + 'T12:00:00').getDay()` in a
// non-UTC runtime could return Sunday (the previous day).

describe('renderDailyCard — day name Phoenix boundary', () => {
  const events = [{
    name: 'Yucca Tap Room Open Mic',
    category: 'music_mic',
    venue_name: 'Yucca Tap Room',
    start_time: '21:00',
  }]

  it('2026-12-14 renders as Monday', () => {
    const html = renderDailyCard(events, '2026-12-14')
    expect(html).toContain('Monday')
    expect(html).not.toContain('Sunday')
  })

  it('2026-12-13 renders as Sunday', () => {
    const html = renderDailyCard(events, '2026-12-13')
    expect(html).toContain('Sunday')
  })

  it('2026-12-15 renders as Tuesday', () => {
    const html = renderDailyCard(events, '2026-12-15')
    expect(html).toContain('Tuesday')
  })
})
