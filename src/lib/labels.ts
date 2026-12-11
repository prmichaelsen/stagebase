/**
 * Shared label maps for categories, statuses, and schedule display.
 * Import from here — never copy these to route or component files.
 */

export const CAT_LABEL: Record<string, string> = {
  comedy_mic:        'Comedy',
  music_mic:         'Music',
  blues_jam:         'Blues jam',
  open_jam:          'Open jam',
  singer_songwriter: 'Songwriter',
  poetry_mic:        'Poetry',
  jazz_jam:          'Jazz jam',
  acoustic_night:    'Acoustic',
  other:             'Other',
}

export const STATUS_LABEL: Record<string, string> = {
  confirmed:  'Confirmed',
  likely:     'Likely',
  unverified: 'Unverified',
  cancelled:  'Cancelled',
}

export const STATUS_DESC: Record<string, string> = {
  confirmed:  'The venue lists this on its own site or calendar, recently checked.',
  likely:     'We found it on a listing site and it looks consistent.',
  unverified: 'We found this on a listing site but have not checked the primary source.',
  cancelled:  'This event has been cancelled or the venue has closed.',
}

export const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const RRULE_DAY: Record<string, string> = {
  MO: 'Monday', TU: 'Tuesday', WE: 'Wednesday', TH: 'Thursday',
  FR: 'Friday', SA: 'Saturday', SU: 'Sunday',
}

/** SHAPES array for event card risograph decorations. */
export const SHAPES = [
  'width:120px;height:120px;right:-24px;bottom:-46px;border-radius:50%;background:radial-gradient(circle,var(--ink2) 1.6px,transparent 2.1px) 0 0/6px 6px',
  'width:90px;height:90px;right:-26px;top:40px;background:var(--ink2);opacity:var(--shape-op);transform:rotate(24deg)',
  'width:0;height:0;right:-6px;bottom:-10px;border-left:60px solid transparent;border-right:60px solid transparent;border-bottom:96px solid var(--ink3);opacity:var(--shape-op)',
  'width:170px;height:34px;right:-40px;top:70px;background:repeating-linear-gradient(90deg,var(--ink3) 0 4px,transparent 4px 10px);opacity:.6',
]
