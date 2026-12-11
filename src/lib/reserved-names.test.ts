import { describe, it, expect } from 'vitest'
import { isReservedName, RESERVED_NAMES } from './reserved-names'

describe('isReservedName', () => {
  it('blocks every path segment we have ever used', () => {
    const pathSegments = ['e', 'terms', 'privacy', 'list', 'host', 'api',
      'og', 'og-render', 'c', 'ask', 'signin', 'login', 'logout', 'signup',
      'unsubscribe', 'review', 'feedback', 'favicon', 'apple-touch-icon',
      'site', 'static', 'assets']
    for (const seg of pathSegments) {
      expect(isReservedName(seg), `"${seg}" should be reserved`).toBe(true)
    }
  })

  it('blocks system names', () => {
    const system = ['admin', 'administrator', 'hi', 'help', 'support', 'root',
      'www', 'mail', 'stagebase', 'about', 'settings', 'account', 'me',
      'new', 'search', 'user', 'users', 'u', '-']
    for (const name of system) {
      expect(isReservedName(name), `"${name}" should be reserved`).toBe(true)
    }
  })

  it('is case-insensitive', () => {
    expect(isReservedName('Admin')).toBe(true)
    expect(isReservedName('STAGEBASE')).toBe(true)
    expect(isReservedName('Host')).toBe(true)
    expect(isReservedName('LIST')).toBe(true)
  })

  it('strips whitespace before comparing', () => {
    expect(isReservedName('  admin  ')).toBe(true)
    expect(isReservedName('\thost\n')).toBe(true)
  })

  it('allows ordinary usernames', () => {
    expect(isReservedName('alice')).toBe(false)
    expect(isReservedName('patrickm')).toBe(false)
    expect(isReservedName('openmic_phx')).toBe(false)
    expect(isReservedName('user123')).toBe(false)
  })

  it('covers all path segments in RESERVED_NAMES', () => {
    // Verifies the set is non-empty and every entry blocks itself
    expect(RESERVED_NAMES.size).toBeGreaterThan(0)
    for (const name of RESERVED_NAMES) {
      expect(isReservedName(name), `"${name}" from set should be reserved`).toBe(true)
    }
  })
})
