/**
 * SB-XXXX claim code generation for Stagebase host claims.
 *
 * Code format: SB-[4 alphanumeric chars, no ambiguous chars]
 * Ambiguous chars excluded: 0, O, 1, I, l
 * Alphabet: 2-9, A-H, J-N, P-Z (32 chars total)
 *
 * Example: SB-7PXK
 *
 * Hosts post this code anywhere publicly visible (social, bio, etc.)
 * so an admin can spot-check it. It's short and unambiguous.
 */

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
const CODE_LEN = 4

/**
 * Generate a new SB-XXXX code using Web Crypto.
 */
export function generateHostCode(): string {
  const bytes = new Uint8Array(CODE_LEN)
  crypto.getRandomValues(bytes)
  const chars = Array.from(bytes, b => ALPHABET[b % ALPHABET.length])
  return `SB-${chars.join('')}`
}

/**
 * Validate that a string looks like a SB-XXXX code.
 */
export function isValidHostCode(code: string): boolean {
  return /^SB-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/.test(code)
}
