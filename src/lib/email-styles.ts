/**
 * Shared email styling utilities for Stagebase.
 *
 * All transactional emails ship light by default. Dark-mode clients
 * (Apple Mail, Gmail iOS with color-scheme support) switch to the
 * Stagebase dark palette via @media (prefers-color-scheme: dark).
 *
 * Pattern:
 *   1. Add emailColorSchemeMeta() in <head> alongside <meta charset>.
 *   2. Add <style>${emailDarkStyles()}</style> in <head>.
 *   3. Use sb-* class names on elements in the template.
 *   4. Set inline styles to light-mode colors.
 *
 * The !important overrides in the media query beat the inline styles
 * in clients that support @media (prefers-color-scheme: dark), including
 * Apple Mail and Gmail iOS ≥ iOS 13 when color-scheme meta is present.
 */

/** <meta> tags for color-scheme support. Add in <head>. */
export function emailColorSchemeMeta(): string {
  return [
    '<meta name="color-scheme" content="light dark">',
    '<meta name="supported-color-schemes" content="light dark">',
  ].join('\n  ')
}

/** CSS block for dark-mode overrides. Wrap in <style> in <head>. */
export function emailDarkStyles(): string {
  return `
  @media (prefers-color-scheme: dark) {
    .sb-bg          { background-color: #0f0f11 !important; color: #e8e8ea !important; }
    .sb-text        { color: #e8e8ea !important; }
    .sb-muted       { color: #a0a0b8 !important; }
    .sb-eyebrow     { color: #8080ff !important; }
    .sb-dimmed      { color: #8888a0 !important; }
    .sb-dimmed-link { color: #8888a0 !important; text-decoration: underline !important; }
    .sb-link        { color: #8080ff !important; text-decoration: underline !important; }
    .sb-strong      { color: #e8e8ea !important; }
    .sb-divider     { border-bottom-color: #2a2a3a !important; }
    .sb-event-link  { color: #8080ff !important; text-decoration: underline !important; }
    .sb-event-meta  { color: #a0a0b8 !important; }
    .sb-event-venue { color: #686880 !important; }
    .sb-btn-primary {
      background-color: #8080ff !important;
      color: #0f0f11 !important;
      border-color: #8080ff !important;
      box-shadow: 3px 3px 0 #4b4bd6 !important;
    }
    .sb-btn-secondary {
      background-color: #1b1b38 !important;
      color: #e8e8ea !important;
      border-color: #8080ff !important;
    }
  }
`
}
