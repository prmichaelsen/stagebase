import { describe, it, expect } from 'vitest'
import { sourceDomain } from './sources'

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
