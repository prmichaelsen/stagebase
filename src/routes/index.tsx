import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { getHomeDataFn, getSmsEnabledFn, getEventsByDateFn } from '../utils/serverFns'
import type { Event } from '../utils/types'
import { InfiniteStrip } from '../components/InfiniteStrip'
import { MonthPicker } from '../components/MonthPicker'
import { StatusBadge } from '../components/StatusBadge'
// ChatPanel is now in __root.tsx — chat state lifted to root layout
import { SuggestionSheet } from '../components/SuggestionSheet'
import { RemindMeSheet } from '../components/RemindMeSheet'
import { AddToCalendarSheet } from '../components/AddToCalendarSheet'
import { MenuSheet } from '../components/MenuSheet'
import { ContactSheet } from '../components/ContactSheet'
import { WeeklyRoundupSheet } from '../components/WeeklyRoundupSheet'
import { LocationSheet } from '../components/LocationSheet'
import {
  IcoMonitor, IcoSun, IcoMoon, IcoPin, IcoCal, IcoBell,
  IcoSearch, IcoLink, IcoX, IcoChevronRight, IcoPlus, IcoUnverifiedBadge,
  IcoFoldedMap, IcoNavigation,
} from '../components/icons'
import { CAT_LABEL, DAY_LONG, SHAPES } from '../lib/labels'
import { todayPhoenix, formatSearchDate, fmtTimeParts } from '../lib/dates'
import { sourceDomain } from '../lib/sources'
import { fuzzyScore } from '../lib/search'
import { formatDrivingMiles } from '../lib/driving-miles'
import {
  getStoredLocation, saveLocation, clearStoredLocation,
  type UserLocation,
} from '../lib/location'
import {
  partitionByCache, setCachedDriveResult,
  type VenueCoord,
} from '../lib/drive-time-cache'
import { useWeblab } from '../useWeblab'
import { SkippedEventCard } from '../components/SkippedEventCard'
import { SKIPPED_EVENTS_FLAG, skippedVariant, mergeSkipped } from '../lib/skipped-chrome'

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>) => ({
    date: typeof search.date === 'string' ? search.date : undefined,
  }),
  loader: async () => {
    const [home, { smsEnabled }] = await Promise.all([
      getHomeDataFn(),
      getSmsEnabledFn(),
    ])
    return { ...home, smsEnabled }
  },
  head: () => ({
    meta: [
      { title: 'Stagebase — Open mics and jams around the Valley' },
      { name: 'description', content: 'Find open mics, comedy nights, music jams, and more around the Phoenix metro.' },
      { property: 'og:title', content: 'Stagebase — Open mics and jams around the Valley' },
      { property: 'og:description', content: 'Find open mics, comedy nights, music jams, and more around the Phoenix metro.' },
      { property: 'og:image', content: 'https://stagebase.app/og-home.png' },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:url', content: 'https://stagebase.app/' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: Home,
})

// Convert inline style string to React style object
function parseShape(s: string): React.CSSProperties {
  const obj: Record<string, string> = {}
  for (const decl of s.split(';')) {
    const idx = decl.indexOf(':')
    if (idx < 0) continue
    const k = decl.slice(0, idx).trim().replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
    obj[k] = decl.slice(idx + 1).trim()
  }
  return obj as React.CSSProperties
}

// ── Event Card ───────────────────────────────────────────────────────────────

function EventCard({
  event, idx, isPast, driveMinutes, driveMiles, onRemind, onCalendar,
}: {
  event: Event; idx: number; smsEnabled: boolean; isPast: boolean
  driveMinutes?: number | null
  driveMiles?: number | null
  onRemind: (seriesId: string, seriesName: string, nextDate: string | null) => void
  onCalendar: (eventId: string, eventName: string, eventDate: string, startTime: string | null) => void
}) {
  const navigate = useNavigate()
  const [hm, ap] = event.start_time ? fmtTimeParts(event.start_time) : ['TBA', '']
  const catLabel = CAT_LABEL[event.category] ?? event.category
  const detailPath = event.series_id ? `/-/e/${event.series_id}` : null
  const srcDomain = sourceDomain(event.source_url)

  function handleCardClick(e: React.MouseEvent) {
    if ((e.target as HTMLElement).closest('a,button')) return
    if (detailPath) void navigate({ to: detailPath as never })
  }

  return (
    <article
      className="card"
      data-status={event.status}
      onClick={handleCardClick}
      style={detailPath ? { cursor: 'pointer' } : undefined}
    >
      <span className="shape" aria-hidden style={{ position: 'absolute', zIndex: -1, mixBlendMode: 'var(--blend)' as never, ...parseShape(SHAPES[idx % SHAPES.length]) }} />
      <div className="r1">
        <span className="tm">
          <span className="time mis" data-t={hm}>{hm}</span>
          {ap && <small className="ap">{ap}</small>}
        </span>
        <span className="cat">{catLabel}</span>
      </div>
      <h3>{event.name}</h3>
      <div className="where">
        <IcoPin />
        <span>
          {event.venue_name ?? ''}
          {event.venue_city && <b>{event.venue_city}</b>}
        </span>
      </div>
      {/* Mapbox driving result only; no answer means no row (no straight-line fallback). */}
      {driveMiles != null && driveMinutes != null && (
        <div className="dist">
          <IcoFoldedMap />
          <span>{formatDrivingMiles(driveMiles)} · {driveMinutes} min</span>
        </div>
      )}
      <div className="r3">
        <div className="tags">
          {event.tags.map(tag => <span key={tag}>{tag}</span>)}
        </div>
        <StatusBadge status={event.status} />
      </div>
      {!isPast && (
        <div className="acts">
          <button
            type="button"
            onClick={() => onCalendar(event.id, event.name, event.date, event.start_time ?? null)}
          >
            <IcoCal /> Add to calendar
          </button>
          <button
            type="button"
            onClick={() => onRemind(event.series_id ?? '', event.name, event.date)}
            disabled={!event.series_id}
          >
            <IcoBell /> Remind me
          </button>
        </div>
      )}
      <div className="src-line">
        {srcDomain && <span className="src-label"><IcoLink />Source: {srcDomain}</span>}
        {detailPath && (
          <a className="det-chip" href={detailPath} onClick={e => e.stopPropagation()}>
            Details <IcoChevronRight />
          </a>
        )}
      </div>
    </article>
  )
}

// ── Empty day message ────────────────────────────────────────────────────────

function EmptyDay({
  dayLabel, events, unverifiedCount, onShowUnverified, onSuggest, isPast,
}: {
  dayLabel: string
  /** Visible (non-unverified or showUnverified) events, for next-day chips. */
  events: Event[]
  unverifiedCount: number
  onShowUnverified: () => void
  onSuggest: () => void
  /** True when the selected date is before today — hides suggest/next links. */
  isPast: boolean
}) {
  const today = todayPhoenix()
  // Find next 2 days after today that have visible events (only for future/today views)
  const dateSet = new Set(events.map(e => e.date))
  const nextDays: Array<{ date: string; count: number }> = []
  if (!isPast) {
    for (let i = 1; i <= 14 && nextDays.length < 2; i++) {
      const d = new Date(today + 'T12:00:00')
      d.setDate(d.getDate() + i)
      const dateStr = d.toISOString().slice(0, 10)
      if (dateSet.has(dateStr)) {
        const count = events.filter(e => e.date === dateStr).length
        nextDays.push({ date: dateStr, count })
      }
    }
  }

  return (
    <div className="empty-day">
      <p>
        {unverifiedCount > 0
          ? `Nothing verified for ${dayLabel}`
          : isPast
            ? `Nothing listed for ${dayLabel}`
            : `Nothing listed for ${dayLabel} yet`}
      </p>
      {unverifiedCount > 0 && (
        <p className="unv-line">
          {unverifiedCount} unverified {unverifiedCount === 1 ? 'listing' : 'listings'},{' '}
          <button type="button" onClick={onShowUnverified}>show them</button>
        </p>
      )}
      {!isPast && (
        <>
          <div className="empty-day-links">
            <button type="button" className="empty-day-suggest" onClick={onSuggest}>
              Missing a mic? Tell us
            </button>
            <a href="/-/list" className="lmf-entry-link">Run a mic? List it</a>
          </div>
          {nextDays.length > 0 && (
            <div className="next-day-chips">
              {nextDays.map(({ date, count }) => (
                <a key={date} className="next-day-chip" href={`/?date=${date}`}>
                  Next: {formatSearchDate(date)}, {count} {count === 1 ? 'event' : 'events'}
                </a>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// ── Home ─────────────────────────────────────────────────────────────────────

function Home() {
  const { events: loadedEvents, cats, series, smsEnabled } = Route.useLoaderData()
  // The loader keeps dates a series skipped. `events` is the live list that
  // every count, dot, search and next-day chip uses; skipped dates are shown
  // only in the day list, and only under a stagebase-skipped-events treatment.
  const events = useMemo(() => loadedEvents.filter(e => !e.skipped), [loadedEvents])
  const skippedEvents = useMemo(() => loadedEvents.filter(e => e.skipped), [loadedEvents])
  const { date: urlDate } = Route.useSearch()
  const today = todayPhoenix()

  // Default to today; show EmptyDay if today has no events.
  // Respect ?date=X from EmptyDay next-day links.
  const [selectedDate, setSelectedDate] = useState(urlDate ?? today)

  // Keep in sync when ?date param changes (e.g. user clicks a next-day chip)
  useEffect(() => {
    if (urlDate) setSelectedDate(urlDate)
  }, [urlDate])
  const [scrollSignal, setScrollSignal] = useState(0)
  const [pickerOpen, setPickerOpen]     = useState(false)
  const [activeCat, setActiveCat]       = useState('all')
  const [q, setQ]                       = useState('')
  const [theme, setTheme]               = useState<'system' | 'light' | 'dark'>('system')
  const [menuOpen, setMenuOpen]           = useState(false)
  const [contactOpen, setContactOpen]     = useState(false)
  const [roundupOpen, setRoundupOpen]     = useState(false)
  const [suggestOpen, setSuggestOpen]     = useState(false)
  const [remindState, setRemindState]     = useState<{
    seriesId: string; seriesName: string; nextDate: string | null
  } | null>(null)
  const [calendarState, setCalendarState] = useState<{
    eventId: string; eventName: string; eventDate: string; startTime: string | null
  } | null>(null)
  const [showUnverified, setShowUnverified] = useState(false)

  // Distance feature (behind weblab stagebase-distance)
  const { treatment: distanceTreatment } = useWeblab('stagebase-distance')
  const distanceEnabled = distanceTreatment === 'T1'
  const { treatment: skippedTreatment } = useWeblab(SKIPPED_EVENTS_FLAG)
  const skippedLook = skippedVariant(skippedTreatment)
  const [userLoc, setUserLoc] = useState<UserLocation | null>(null)
  const [locationSheetOpen, setLocationSheetOpen] = useState(false)
  // Drive times keyed by venue_id (minutes). Populated after Mapbox Matrix call.
  const [driveMinutes, setDriveMinutes] = useState<Record<string, number>>({})
  // Driving miles keyed by venue_id. Populated alongside driveMinutes from Mapbox distance.
  const [driveMiles, setDriveMiles] = useState<Record<string, number>>({})

  // Events for a past or far-future date — fetched on demand, not in the home loader.
  const [extraEvents, setExtraEvents] = useState<Event[]>([])

  // selectedDate is "past" when it's before today in Phoenix time.
  const isPastDate = selectedDate < today

  useEffect(() => {
    if (selectedDate >= today) {
      setExtraEvents([])
      return
    }
    // Past date — fetch from server (not in the 60-day home window)
    getEventsByDateFn({ data: { date: selectedDate } })
      .then(({ events: ev }) => setExtraEvents(ev))
      .catch(() => setExtraEvents([]))
  }, [selectedDate, today])

  useEffect(() => {
    try {
      const t = localStorage.getItem('stagebase-theme')
      if (t === 'light' || t === 'dark') setTheme(t as 'light' | 'dark')
    } catch {}
    try {
      if (localStorage.getItem('stagebase-show-unverified') === 'true') setShowUnverified(true)
    } catch {}
    // Load persisted user location
    setUserLoc(getStoredLocation())
  }, [])

  // Fetch drive times from Mapbox Matrix (proxied) when location or venues change.
  // Only runs when stagebase-distance is T1. Checks cache first; only calls
  // the API for venues with no cached result. Results are stored in state and
  // written back to cache for 24 h.
  // Results are per origin: clear them whenever the location changes so a
  // failed fetch can never show distances from an earlier location.
  useEffect(() => {
    setDriveMinutes({})
    setDriveMiles({})
  }, [distanceEnabled, userLoc])

  useEffect(() => {
    if (!distanceEnabled || !userLoc) return

    const venuesWithCoords: VenueCoord[] = []
    const seen = new Set<string>()
    for (const e of events) {
      if (e.venue_id && e.venue_lat != null && e.venue_lng != null && !seen.has(e.venue_id)) {
        seen.add(e.venue_id)
        venuesWithCoords.push({ id: e.venue_id, lat: e.venue_lat, lng: e.venue_lng })
      }
    }

    if (venuesWithCoords.length === 0) return

    const { cached, uncached } = partitionByCache(userLoc.lat, userLoc.lng, venuesWithCoords)

    // Seed state with cached results immediately.
    if (Object.keys(cached).length > 0) {
      const minutesFromCache: Record<string, number> = {}
      const milesFromCache: Record<string, number> = {}
      for (const [id, result] of Object.entries(cached)) {
        minutesFromCache[id] = result.minutes
        if (result.miles != null) milesFromCache[id] = result.miles
      }
      setDriveMinutes(prev => ({ ...prev, ...minutesFromCache }))
      if (Object.keys(milesFromCache).length > 0) {
        setDriveMiles(prev => ({ ...prev, ...milesFromCache }))
      }
    }

    if (uncached.length === 0) return

    // Fetch uncached venues in batches of 24 (Mapbox Matrix limit: 25 coords).
    const batches: VenueCoord[][] = []
    for (let i = 0; i < uncached.length; i += 24) {
      batches.push(uncached.slice(i, i + 24))
    }

    let cancelled = false
    ;(async () => {
      for (const batch of batches) {
        if (cancelled) break
        try {
          const res = await fetch('/api/drive-times', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ olat: userLoc.lat, olng: userLoc.lng, venueIds: batch.map(v => v.id) }),
          })
          if (!res.ok) continue
          const data = await res.json() as { results?: Array<{id: string; minutes: number; miles?: number}> }
          if (!Array.isArray(data.results)) continue
          const minutesUpdate: Record<string, number> = {}
          const milesUpdate: Record<string, number> = {}
          for (const r of data.results) {
            minutesUpdate[r.id] = r.minutes
            if (r.miles != null) milesUpdate[r.id] = r.miles
            setCachedDriveResult(userLoc.lat, userLoc.lng, r.id, r.minutes, r.miles)
          }
          if (!cancelled && Object.keys(minutesUpdate).length > 0) {
            setDriveMinutes(prev => ({ ...prev, ...minutesUpdate }))
            setDriveMiles(prev => ({ ...prev, ...milesUpdate }))
          }
        } catch {
          // Failure: no distance row on cards, no error shown.
        }
      }
    })()

    return () => { cancelled = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [distanceEnabled, userLoc, events])

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'light' || theme === 'dark') {
      root.dataset.theme = theme
      try { localStorage.setItem('stagebase-theme', theme) } catch {}
    } else {
      delete root.dataset.theme
      try { localStorage.removeItem('stagebase-theme') } catch {}
    }
  }, [theme])

  useEffect(() => {
    try {
      if (showUnverified) {
        localStorage.setItem('stagebase-show-unverified', 'true')
      } else {
        localStorage.removeItem('stagebase-show-unverified')
      }
    } catch {}
  }, [showUnverified])

  const searching = q.trim() !== ''

  function matchesCat(e: Event) {
    return activeCat === 'all' || e.category === activeCat
  }

  function matchesStatus(e: Event) {
    return showUnverified || e.status !== 'unverified'
  }

  const dayCounts = useMemo<Record<string, number>>(() => {
    const counts: Record<string, number> = {}
    for (const e of events) {
      if (matchesCat(e) && matchesStatus(e) && (!searching || fuzzyScore(q, e) > 0)) {
        counts[e.date] = (counts[e.date] ?? 0) + 1
      }
    }
    return counts
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, activeCat, searching, q, showUnverified])

  // Events for the selected date: use extraEvents for past dates, the loaded window otherwise.
  const eventsForSelectedDate = useMemo(
    () => isPastDate ? extraEvents.filter(e => !e.skipped) : events.filter(e => e.date === selectedDate),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isPastDate, extraEvents, events, selectedDate],
  )

  const filtered = eventsForSelectedDate
    .filter(e => matchesCat(e) && matchesStatus(e))
    .sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? ''))

  // Skipped dates of the selected day, shown only when a treatment has a look for them.
  const skippedForDay = skippedLook && !searching
    ? (isPastDate ? extraEvents : skippedEvents).filter(e => e.skipped && e.date === selectedDate && matchesCat(e))
    : []
  const shown = mergeSkipped(filtered, skippedForDay)

  const searchResults = searching
    ? events
        .filter(e => matchesCat(e) && matchesStatus(e) && fuzzyScore(q, e) > 0)
        .sort((a, b) => {
          const dc = a.date.localeCompare(b.date)
          return dc !== 0 ? dc : (a.start_time ?? '').localeCompare(b.start_time ?? '')
        })
    : []

  // Count of unverified events that the chip would add (for label + empty-day message).
  const unverifiedCountForDay = useMemo(() => {
    if (searching) {
      return events.filter(e => matchesCat(e) && e.status === 'unverified' && fuzzyScore(q, e) > 0).length
    }
    return eventsForSelectedDate.filter(e => matchesCat(e) && e.status === 'unverified').length
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventsForSelectedDate, events, activeCat, q, searching])

  // Visible events (respects status filter) — used for EmptyDay next-day chips.
  const visibleEvents = useMemo(
    () => events.filter(e => matchesStatus(e)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [events, showUnverified],
  )

  const searchByDate: Record<string, Event[]> = {}
  for (const e of searchResults) {
    if (!searchByDate[e.date]) searchByDate[e.date] = []
    searchByDate[e.date].push(e)
  }

  const selDow = new Date(selectedDate + 'T12:00:00').getDay()
  const dayLabel = selectedDate === today ? 'Tonight' : DAY_LONG[selDow]

  const catChips: Array<[string, string]> = [['all', 'All']]
  for (const { category } of cats) {
    if (CAT_LABEL[category]) catChips.push([category, CAT_LABEL[category]])
  }

  return (
    <div className="wrap">
      <header className="top">
        <a className="brand mis" data-t="Stagebase" href="/">Stagebase</a>
        <div className="theme sb-theme-header" role="group" aria-label="Theme">
          {(['system', 'light', 'dark'] as const).map(v => (
            <button key={v} type="button" data-v={v} aria-pressed={theme === v} onClick={() => setTheme(v)}
              aria-label={`${v} theme`}>
              {v === 'system' ? <IcoMonitor /> : v === 'light' ? <IcoSun /> : <IcoMoon />}
              <span>{v === 'system' ? 'System' : v === 'light' ? 'Light' : 'Dark'}</span>
            </button>
          ))}
        </div>
        <button type="button" className="sb-menu-btn" aria-label="Menu"
                onClick={() => setMenuOpen(true)}>
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none"
               stroke="currentColor" strokeWidth="2.6"
               strokeLinecap="round" strokeLinejoin="round"
               aria-hidden="true">
            <path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>
          </svg>
        </button>
      </header>

      <nav className="sb-sitenav" aria-label="Site">
        <a href="/-/list">List a mic</a>
        <button type="button" onClick={() => setSuggestOpen(true)}>
          Tell us about a mic
        </button>
        <button type="button" onClick={() => setRoundupOpen(true)}>
          Weekly roundup
        </button>
        <button type="button" onClick={() => setContactOpen(true)}>
          Contact
        </button>
        <a href="https://bsky.app/profile/stagebase.app" target="_blank"
           rel="noopener" className="sb-sitenav-bsky">
          @stagebase.app
        </a>
      </nav>

      <InfiniteStrip
        series={series}
        activeCat={activeCat}
        searching={searching}
        dayCounts={dayCounts}
        selectedDate={selectedDate}
        scrollSignal={scrollSignal}
        onSelectDate={setSelectedDate}
        onOpenPicker={() => setPickerOpen(true)}
      />

      <section className="poster">
        <div className="blob a" /><div className="blob b" />
        {searching
          ? <h1 className="mis" data-t="Results">Results</h1>
          : <h1 className="mis" data-t={dayLabel}>{dayLabel}</h1>
        }
        {searching
          ? <span className="count">{searchResults.length} {searchResults.length === 1 ? 'result' : 'results'} for &ldquo;{q}&rdquo;</span>
          : <span className="count">{filtered.length} {filtered.length === 1 ? 'event' : 'events'}</span>
        }
      </section>

      <section className="controls">
        <label className="search">
          <IcoSearch />
          <input type="search" placeholder="Search" aria-label="Search events"
            value={q} onChange={e => setQ(e.target.value)} />
          {searching && (
            <button type="button" className="search-clear" onClick={() => setQ('')} aria-label="Clear search">
              <IcoX />
            </button>
          )}
        </label>
        <nav className="cats" aria-label="Categories">
          {distanceEnabled && (
            userLoc ? (
              <span className="cats-loc-chip cats-loc-chip--set">
                <button
                  type="button"
                  className="cats-loc-body"
                  onClick={() => setLocationSheetOpen(true)}
                  aria-label={`Near ${userLoc.label} — tap to change`}
                >
                  <IcoNavigation />
                  <span className="cats-loc-label">{userLoc.label}</span>
                </button>
                <button
                  type="button"
                  className="cats-loc-clear"
                  aria-label="Clear location"
                  onClick={() => { clearStoredLocation(); setUserLoc(null) }}
                >
                  <IcoX />
                </button>
              </span>
            ) : (
              <button
                type="button"
                className="cats-loc-chip"
                onClick={() => setLocationSheetOpen(true)}
              >
                <IcoNavigation />
                Set location
              </button>
            )
          )}
          {catChips.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={activeCat === k} onClick={() => setActiveCat(k)}>
              {label}
            </button>
          ))}
          <span className="unv-sep" aria-hidden />
          <button
            type="button"
            className="unv-chip"
            aria-pressed={showUnverified}
            onClick={() => setShowUnverified(v => !v)}
          >
            {showUnverified ? <IcoUnverifiedBadge /> : <IcoPlus />}
            <span>Unverified ({unverifiedCountForDay})</span>
            {showUnverified && <IcoX />}
          </button>
        </nav>
      </section>

      {searching && searchResults.length === 0 && (
        <p className="empty">No results for &ldquo;{q}&rdquo;</p>
      )}
      {!searching && shown.length === 0 && (
        <EmptyDay
          dayLabel={dayLabel}
          events={visibleEvents}
          unverifiedCount={unverifiedCountForDay}
          onShowUnverified={() => setShowUnverified(true)}
          onSuggest={() => setSuggestOpen(true)}
          isPast={isPastDate}
        />
      )}
      {(searching ? searchResults.length > 0 : shown.length > 0) && (
        <main className="grid">
          {searching
            ? Object.entries(searchByDate).map(([date, dayEvts]) => (
                <Fragment key={date}>
                  <h2 className="search-date">{formatSearchDate(date)}</h2>
                  {dayEvts.map((e, i) => (
                    <EventCard
                      key={e.id} event={e} idx={i}
                      smsEnabled={smsEnabled}
                      isPast={e.date < today}
                      driveMinutes={e.venue_id ? driveMinutes[e.venue_id] ?? null : null}
                      driveMiles={e.venue_id ? driveMiles[e.venue_id] ?? null : null}
                      onRemind={(sid, sn, nd) => setRemindState({ seriesId: sid, seriesName: sn, nextDate: nd })}
                      onCalendar={(eid, en, ed, st) => setCalendarState({ eventId: eid, eventName: en, eventDate: ed, startTime: st })}
                    />
                  ))}
                </Fragment>
              ))
            : shown.map((e, i) => e.skipped && skippedLook ? (
                <SkippedEventCard key={e.id} event={e} variant={skippedLook} />
              ) : (
                <EventCard
                  key={e.id} event={e} idx={i}
                  smsEnabled={smsEnabled}
                  isPast={isPastDate}
                  driveMinutes={e.venue_id ? driveMinutes[e.venue_id] ?? null : null}
                  driveMiles={e.venue_id ? driveMiles[e.venue_id] ?? null : null}
                  onRemind={(sid, sn, nd) => setRemindState({ seriesId: sid, seriesName: sn, nextDate: nd })}
                  onCalendar={(eid, en, ed, st) => setCalendarState({ eventId: eid, eventName: en, eventDate: ed, startTime: st })}
                />
              ))
          }
          {!searching && shown.length > 0 && !isPastDate && (
            <div className="more-links">
              <button type="button" className="empty-day-suggest"
                      onClick={() => setSuggestOpen(true)}>
                Missing a mic? Tell us
              </button>
              <a href="/-/list" className="lmf-entry-link">Run a mic? List it</a>
            </div>
          )}
        </main>
      )}

      {menuOpen && (
        <MenuSheet
          theme={theme}
          onTheme={setTheme}
          onSuggest={() => { setSuggestOpen(true); setMenuOpen(false) }}
          onRoundup={() => { setRoundupOpen(true); setMenuOpen(false) }}
          onContact={() => { setContactOpen(true); setMenuOpen(false) }}
          onClose={() => setMenuOpen(false)}
        />
      )}
      {contactOpen && <ContactSheet onClose={() => setContactOpen(false)} />}
      {roundupOpen && <WeeklyRoundupSheet onClose={() => setRoundupOpen(false)} />}
      {suggestOpen && <SuggestionSheet onClose={() => setSuggestOpen(false)} />}
      {distanceEnabled && locationSheetOpen && (
        <LocationSheet
          current={userLoc}
          onSet={loc => { saveLocation(loc); setUserLoc(loc) }}
          onClear={() => { clearStoredLocation(); setUserLoc(null) }}
          onClose={() => setLocationSheetOpen(false)}
        />
      )}
      {remindState && (
        <RemindMeSheet
          seriesId={remindState.seriesId}
          seriesName={remindState.seriesName}
          nextDate={remindState.nextDate}
          smsEnabled={smsEnabled}
          onClose={() => setRemindState(null)}
        />
      )}
      {calendarState && (
        <AddToCalendarSheet
          eventId={calendarState.eventId}
          eventName={calendarState.eventName}
          eventDate={calendarState.eventDate}
          eventStartTime={calendarState.startTime}
          onClose={() => setCalendarState(null)}
        />
      )}

      {pickerOpen && (
        <MonthPicker
          series={series}
          activeCat={activeCat}
          selectedDate={selectedDate}
          onSelect={date => { setSelectedDate(date); setScrollSignal(n => n + 1); setPickerOpen(false) }}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  )
}
