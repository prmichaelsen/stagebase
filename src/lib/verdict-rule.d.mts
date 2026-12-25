export const DEFAULT_WINDOW_SEC: number
export function statusFromVerdict(
  verdict: string | null,
  verdictAt: number | null,
  nowSec: number,
  windowSec?: number,
): 'confirmed' | 'likely' | 'unverified'
export function latestValidChecksSql(where?: string): string
export const SERIES_WITH_FUTURE_EVENTS_SQL: string
export const MISALIGNED_EVENTS_WHERE: string
