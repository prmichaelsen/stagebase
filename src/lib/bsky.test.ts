/**
 * Tests for Bluesky post-text helpers:
 *   categoryEmoji  — music/comedy/other → trailing emoji after 🎤
 *   buildBskyPost  — text + link facets
 *   bskyLinkFacets — UTF-8 byte-offset facets
 */

import { describe, it, expect } from 'vitest'
import { categoryEmoji, buildBskyPost, bskyLinkFacets } from './bsky'

// ── categoryEmoji ─────────────────────────────────────────────────────────────

describe('categoryEmoji', () => {
  it('music_mic → 🎶', () => expect(categoryEmoji('music_mic')).toBe('🎶'))
  it('blues_jam → 🎸', () => expect(categoryEmoji('blues_jam')).toBe('🎸'))
  it('open_jam → 🎸🥁🎹', () => expect(categoryEmoji('open_jam')).toBe('🎸🥁🎹'))
  it('singer_songwriter → 🎶', () => expect(categoryEmoji('singer_songwriter')).toBe('🎶'))
  it('jazz_jam → 🎶', () => expect(categoryEmoji('jazz_jam')).toBe('🎶'))
  it('acoustic_night → 🎶', () => expect(categoryEmoji('acoustic_night')).toBe('🎶'))
  it('comedy_mic → 🎭', () => expect(categoryEmoji('comedy_mic')).toBe('🎭'))
  it('poetry_mic → "" (no extra emoji)', () => expect(categoryEmoji('poetry_mic')).toBe(''))
  it('other → ""', () => expect(categoryEmoji('other')).toBe(''))
  it('unknown category → ""', () => expect(categoryEmoji('something_else')).toBe(''))
})

// ── buildBskyPost: text ───────────────────────────────────────────────────────

describe('buildBskyPost — text', () => {
  it('music mic adds 🎶 immediately after 🎤', () => {
    const { text } = buildBskyPost({
      dayName: 'Monday',
      name: 'Valley Open Mic',
      venue: 'The Venue, Phoenix',
      time: '9pm',
      category: 'music_mic',
    })
    expect(text).toContain('🎤🎶')
    expect(text).not.toContain('🎭')
  })

  it('comedy mic adds 🎭 immediately after 🎤', () => {
    const { text } = buildBskyPost({
      dayName: 'Tuesday',
      name: 'Comedy Night',
      venue: 'The Venue, Tempe',
      time: '8pm',
      category: 'comedy_mic',
    })
    expect(text).toContain('🎤🎭')
    expect(text).not.toContain('🎶')
  })

  it('poetry mic has 🎤 only — no second emoji', () => {
    const { text } = buildBskyPost({
      dayName: 'Wednesday',
      name: 'Poetry Slam',
      venue: 'The Venue, Mesa',
      time: '7pm',
      category: 'poetry_mic',
    })
    expect(text).toContain('🎤 stagebase.app')
    expect(text).not.toContain('🎶')
    expect(text).not.toContain('🎭')
  })

  it('other category has 🎤 only', () => {
    const { text } = buildBskyPost({
      dayName: 'Thursday',
      name: 'Variety Night',
      venue: 'The Venue, Scottsdale',
      time: '8pm',
      category: 'other',
    })
    expect(text).toContain('🎤 stagebase.app')
    expect(text).not.toContain('🎶')
    expect(text).not.toContain('🎭')
  })

  it('blues_jam → 🎤🎸', () => {
    const { text } = buildBskyPost({
      dayName: 'Friday',
      name: 'Blues Jam',
      venue: 'Blues Bar, Tempe',
      time: '7pm',
      category: 'blues_jam',
    })
    expect(text).toContain('🎤🎸')
    expect(text).not.toContain('🎶')
  })

  it('open_jam → 🎤🎸🥁🎹', () => {
    const { text } = buildBskyPost({
      dayName: 'Saturday',
      name: 'Open Jam',
      venue: 'The Venue, Mesa',
      time: '6pm',
      category: 'open_jam',
    })
    expect(text).toContain('🎤🎸🥁🎹')
    expect(text).not.toContain('🎶')
  })

  it('post text ends with stagebase.app', () => {
    const { text } = buildBskyPost({
      dayName: 'Saturday',
      name: 'Some Mic',
      venue: 'Some Venue, Phoenix',
      time: '8pm',
      category: 'music_mic',
    })
    expect(text.endsWith('stagebase.app')).toBe(true)
  })

  it('typical post stays within 300-grapheme Bluesky limit', () => {
    const { text } = buildBskyPost({
      dayName: 'Wednesday',
      name: 'The Super Long Open Mic Night With Many Words In The Name',
      venue: 'The Very Long Venue Name Out On The East Side, Scottsdale',
      time: '10:30pm',
      category: 'comedy_mic',
    })
    const seg = new Intl.Segmenter()
    const count = [...seg.segment(text)].length
    expect(count).toBeLessThanOrEqual(300)
  })
})

// ── buildBskyPost: facets ─────────────────────────────────────────────────────

describe('buildBskyPost — facets', () => {
  it('returns exactly one facet', () => {
    const { facets } = buildBskyPost({
      dayName: 'Monday',
      name: 'Open Mic',
      venue: 'Venue, Phoenix',
      time: '9pm',
      category: 'music_mic',
    })
    expect(facets).toHaveLength(1)
  })

  it('facet links to https://stagebase.app', () => {
    const { facets } = buildBskyPost({
      dayName: 'Monday',
      name: 'Open Mic',
      venue: 'Venue, Phoenix',
      time: '9pm',
      category: 'music_mic',
    })
    expect(facets[0].features[0].$type).toBe('app.bsky.richtext.facet#link')
    expect(facets[0].features[0].uri).toBe('https://stagebase.app')
  })

  it('facet byteStart/byteEnd correctly decode to "stagebase.app" (music)', () => {
    const { text, facets } = buildBskyPost({
      dayName: 'Monday',
      name: 'Open Mic',
      venue: 'Venue, Phoenix',
      time: '9pm',
      category: 'music_mic',  // has 🎤🎶 — both 4-byte emoji before the link
    })
    const enc = new TextEncoder()
    const dec = new TextDecoder()
    const bytes = enc.encode(text)
    const { byteStart, byteEnd } = facets[0].index
    expect(dec.decode(bytes.slice(byteStart, byteEnd))).toBe('stagebase.app')
  })

  it('facet byteStart/byteEnd correctly decode to "stagebase.app" (comedy)', () => {
    const { text, facets } = buildBskyPost({
      dayName: 'Tuesday',
      name: 'Comedy Night',
      venue: 'Venue, Tempe',
      time: '8pm',
      category: 'comedy_mic',  // has 🎤🎭 — both 4-byte emoji before the link
    })
    const enc = new TextEncoder()
    const dec = new TextDecoder()
    const bytes = enc.encode(text)
    const { byteStart, byteEnd } = facets[0].index
    expect(dec.decode(bytes.slice(byteStart, byteEnd))).toBe('stagebase.app')
  })

  it('facet byteStart/byteEnd correctly decode to "stagebase.app" (poetry, no extra emoji)', () => {
    const { text, facets } = buildBskyPost({
      dayName: 'Wednesday',
      name: 'Poetry Slam',
      venue: 'Venue, Mesa',
      time: '7pm',
      category: 'poetry_mic',  // only 🎤 before the link
    })
    const enc = new TextEncoder()
    const dec = new TextDecoder()
    const bytes = enc.encode(text)
    const { byteStart, byteEnd } = facets[0].index
    expect(dec.decode(bytes.slice(byteStart, byteEnd))).toBe('stagebase.app')
  })

  it('music facet byteEnd − byteStart equals UTF-8 byte length of "stagebase.app"', () => {
    const { facets } = buildBskyPost({
      dayName: 'Monday',
      name: 'Open Mic',
      venue: 'Venue, Phoenix',
      time: '9pm',
      category: 'music_mic',
    })
    const enc = new TextEncoder()
    expect(facets[0].index.byteEnd - facets[0].index.byteStart)
      .toBe(enc.encode('stagebase.app').length)
  })
})

// ── bskyLinkFacets ────────────────────────────────────────────────────────────

describe('bskyLinkFacets', () => {
  it('finds one match in plain ASCII text', () => {
    const facets = bskyLinkFacets('hello stagebase.app world', 'stagebase.app', 'https://stagebase.app')
    expect(facets).toHaveLength(1)
    expect(facets[0].index.byteStart).toBe(6)
    expect(facets[0].index.byteEnd).toBe(6 + 'stagebase.app'.length)
  })

  it('accounts for multi-byte emoji before the link (4-byte emoji shifts offset by 4)', () => {
    // 🎤 is 4 bytes, space is 1 byte → link starts at 4+1 = 5
    const facets = bskyLinkFacets('🎤 stagebase.app', 'stagebase.app', 'https://stagebase.app')
    expect(facets[0].index.byteStart).toBe(5)  // 4 (emoji) + 1 (space)
  })

  it('accounts for two 4-byte emoji before link (8+1 = 9)', () => {
    // 🎤🎶 = 8 bytes, space = 1, link starts at 9
    const facets = bskyLinkFacets('🎤🎶 stagebase.app', 'stagebase.app', 'https://stagebase.app')
    expect(facets[0].index.byteStart).toBe(9)  // 4+4 (emoji) + 1 (space)
  })

  it('accounts for three 4-byte emoji before link (12+1 = 13) — open_jam', () => {
    // 🎸🥁🎹 = 12 bytes, space = 1, link starts at 13
    // (open_jam emits 🎤🎸🥁🎹 → 16 bytes for the four emoji, then space)
    const facets = bskyLinkFacets('🎸🥁🎹 stagebase.app', 'stagebase.app', 'https://stagebase.app')
    expect(facets[0].index.byteStart).toBe(13)  // 4+4+4 (emoji) + 1 (space)
  })

  it('facet byteStart/byteEnd correctly decode to "stagebase.app" (open_jam, 4 emoji)', () => {
    const { text, facets } = buildBskyPost({
      dayName: 'Sunday',
      name: 'Sunday Open Jam',
      venue: 'The Venue, Tempe',
      time: '5pm',
      category: 'open_jam',  // 🎤🎸🥁🎹 — four 4-byte emoji before the link
    })
    const enc = new TextEncoder()
    const dec = new TextDecoder()
    const bytes = enc.encode(text)
    const { byteStart, byteEnd } = facets[0].index
    expect(dec.decode(bytes.slice(byteStart, byteEnd))).toBe('stagebase.app')
  })

  it('returns empty array when link text not found', () => {
    const facets = bskyLinkFacets('hello world', 'stagebase.app', 'https://stagebase.app')
    expect(facets).toHaveLength(0)
  })
})
