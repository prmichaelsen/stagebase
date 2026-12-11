import { describe, it, expect } from 'vitest'
import { sourceDomain, isAggregatorDomain, AGGREGATOR_DOMAINS } from './sources'

describe('sourceDomain', () => {
  it('strips www.', () => {
    expect(sourceDomain('https://www.badslava.com/open-mics?state=AZ')).toBe('badslava.com')
  })

  it('strips m.', () => {
    expect(sourceDomain('https://m.facebook.com/pages/rhythm-room')).toBe('facebook.com')
  })

  it('keeps other subdomains', () => {
    expect(sourceDomain('https://events.venue.com/shows')).toBe('events.venue.com')
  })

  it('handles URL with no subdomain', () => {
    expect(sourceDomain('https://rhythmroom.com/openmics')).toBe('rhythmroom.com')
  })

  it('returns null for null', () => {
    expect(sourceDomain(null)).toBeNull()
  })

  it('returns null for undefined', () => {
    expect(sourceDomain(undefined)).toBeNull()
  })

  it('returns null for empty string', () => {
    expect(sourceDomain('')).toBeNull()
  })

  it('returns null for invalid URL', () => {
    expect(sourceDomain('not a url')).toBeNull()
  })

  it('lowercases the hostname', () => {
    expect(sourceDomain('https://INSTAGRAM.com/openmicphx')).toBe('instagram.com')
  })
})

describe('AGGREGATOR_DOMAINS', () => {
  it('contains badslava.com', () => {
    expect(AGGREGATOR_DOMAINS.has('badslava.com')).toBe(true)
  })

  it('contains openmicfinder.com', () => {
    expect(AGGREGATOR_DOMAINS.has('openmicfinder.com')).toBe(true)
  })

  it('contains openmikes.org', () => {
    expect(AGGREGATOR_DOMAINS.has('openmikes.org')).toBe(true)
  })
})

describe('isAggregatorDomain', () => {
  it('returns true for badslava.com URL', () => {
    expect(isAggregatorDomain('https://badslava.com/details.php?id=1234')).toBe(true)
  })

  it('returns true for www.badslava.com URL', () => {
    expect(isAggregatorDomain('https://www.badslava.com/open-mics')).toBe(true)
  })

  it('returns true for openmicfinder.com URL', () => {
    expect(isAggregatorDomain('https://openmicfinder.com/phoenix')).toBe(true)
  })

  it('returns true for openmikes.org URL', () => {
    expect(isAggregatorDomain('https://openmikes.org/az')).toBe(true)
  })

  it('returns false for a primary venue URL', () => {
    expect(isAggregatorDomain('https://rhythmroom.com/open-mic')).toBe(false)
  })

  it('returns false for a Eventbrite URL', () => {
    expect(isAggregatorDomain('https://www.eventbrite.com/e/open-mic-night-123')).toBe(false)
  })

  it('returns false for null', () => {
    expect(isAggregatorDomain(null)).toBe(false)
  })

  it('returns false for empty string', () => {
    expect(isAggregatorDomain('')).toBe(false)
  })

  it('returns false for an invalid URL', () => {
    expect(isAggregatorDomain('not a url')).toBe(false)
  })
})
