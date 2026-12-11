import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Fragment, useEffect, useRef, useState, useMemo } from 'react'
import { getHomeDataFn } from '../utils/serverFns'
import type { Event } from '../utils/types'
import { InfiniteStrip } from '../components/InfiniteStrip'
import { MonthPicker } from '../components/MonthPicker'

export const Route = createFileRoute('/')({
  loader: async () => getHomeDataFn(),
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

// ── Constants ────────────────────────────────────────────────────────────────

const CAT_LABEL: Record<string, string> = {
  comedy_mic: 'Comedy', music_mic: 'Music', blues_jam: 'Blues jam',
  open_jam: 'Open jam', singer_songwriter: 'Songwriter', poetry_mic: 'Poetry',
  jazz_jam: 'Jazz jam', acoustic_night: 'Acoustic', other: 'Other',
}

const DAY_LONG  = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const SHAPES = [
  'width:120px;height:120px;right:-24px;bottom:-46px;border-radius:50%;background:radial-gradient(circle,var(--ink2) 1.6px,transparent 2.1px) 0 0/6px 6px',
  'width:90px;height:90px;right:-26px;top:40px;background:var(--ink2);opacity:var(--shape-op);transform:rotate(24deg)',
  'width:0;height:0;right:-6px;bottom:-10px;border-left:60px solid transparent;border-right:60px solid transparent;border-bottom:96px solid var(--ink3);opacity:var(--shape-op)',
  'width:170px;height:34px;right:-40px;top:70px;background:repeating-linear-gradient(90deg,var(--ink3) 0 4px,transparent 4px 10px);opacity:.6',
]

// ── SVG icons ────────────────────────────────────────────────────────────────

const IcoMonitor = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/></svg>
const IcoSun     = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
const IcoMoon    = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
const IcoPin     = () => <svg viewBox="0 0 24 24" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" stroke="currentColor"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>
const IcoCal     = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><path d="M21 13V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8"/><path d="M3 10h18"/><path d="M16 19h6"/><path d="M19 16v6"/></svg>
const IcoBell    = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/></svg>
const IcoChat    = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>
const IcoSearch  = () => <svg viewBox="0 0 24 24" fill="none" strokeWidth="3" strokeLinecap="square" stroke="currentColor"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
const IcoLink    = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
const IcoX       = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>

const StatusIcon = ({ st }: { st: string }) => {
  if (st === 'confirmed') return <svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" fill="currentColor"/></svg>
  if (st === 'likely')    return <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="8" cy="8" r="6"/><path d="M8 2a6 6 0 0 0 0 12Z" fill="currentColor"/></svg>
  return <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="2.6 2.2"><circle cx="8" cy="8" r="6"/></svg>
}
const STATUS_LABEL: Record<string, string> = {
  confirmed: 'Confirmed', likely: 'Likely', unverified: 'Unverified', cancelled: 'Cancelled',
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function fmtTime(t: string): [string, string] {
  const [h, m] = t.split(':').map(Number)
  const ap = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 || 12
  return [`${h12}:${String(m).padStart(2, '0')}`, ap]
}

function sourceTypeLabel(url: string | null | undefined): string {
  if (!url) return 'Listing site'
  const lower = url.toLowerCase()
  if (lower.includes('eventbrite')) return 'Eventbrite'
  if (lower.includes('badslava') || lower.includes('openmiclisting') ||
      lower.includes('openmic.io') || lower.includes('gigtown')) return 'Listing site'
  return 'Venue website'
}

function todayPlusDays(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}

function formatSearchDate(date: string): string {
  const d = new Date(date + 'T12:00:00')
  const today = new Date(); today.setHours(12, 0, 0, 0)
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000)
  if (diff === 0) return 'Tonight'
  return DAY_LONG[d.getDay()] + ' ' + (d.getMonth() + 1) + '/' + d.getDate()
}

// ── Fuzzy scoring ─────────────────────────────────────────────────────────────

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length
  if (m === 0) return n
  if (n === 0) return m
  const row = Array.from({ length: n + 1 }, (_, i) => i)
  for (let i = 1; i <= m; i++) {
    let prev = i
    for (let j = 1; j <= n; j++) {
      const val = a[i - 1] === b[j - 1] ? row[j - 1] : 1 + Math.min(row[j - 1], row[j], prev)
      row[j - 1] = prev
      prev = val
    }
    row[n] = prev
  }
  return row[n]
}

function fuzzyScore(q: string, event: Event): number {
  if (!q.trim()) return 1
  const qn = q.toLowerCase().trim()
  const parts = [
    event.name ?? '',
    event.venue_name ?? '',
    event.venue_city ?? '',
    CAT_LABEL[event.category] ?? event.category,
    ...event.tags,
  ].filter(Boolean) as string[]
  const hay = parts.map(s => s.toLowerCase()).join(' ')
  if (hay.includes(qn)) return 100
  const qWords = qn.split(/\s+/).filter(Boolean)
  let score = 0
  for (const qw of qWords) {
    const maxDist = qw.length <= 3 ? 0 : qw.length <= 4 ? 1 : 2
    let best = Infinity
    for (const p of parts) {
      for (const hw of p.toLowerCase().split(/\s+/).filter(Boolean)) {
        const d = levenshtein(qw, hw)
        if (d < best) best = d
      }
    }
    if (best <= maxDist) score += (10 - best)
  }
  return score
}

// ── Event Card ───────────────────────────────────────────────────────────────

function EventCard({ event, idx }: { event: Event; idx: number }) {
  const navigate = useNavigate()
  const [hm, ap] = event.start_time ? fmtTime(event.start_time) : ['TBA', '']
  const catLabel = CAT_LABEL[event.category] ?? event.category
  const detailPath = event.series_id ? `/e/${event.series_id}` : null
  const srcLabel = sourceTypeLabel(event.source_url)

  function handleCardClick(e: React.MouseEvent) {
    // Let buttons and links handle their own events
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
      <div className="r3">
        <div className="tags">
          {event.tags.map(tag => <span key={tag}>{tag}</span>)}
        </div>
        <span className="status">
          <StatusIcon st={event.status} />
          {STATUS_LABEL[event.status] ?? event.status}
        </span>
      </div>
      <div className="acts">
        <a className="act-btn" href={`/api/events/${event.id}/gcal`} target="_blank" rel="noreferrer">
          <IcoCal /> Add to calendar
        </a>
        <button type="button" onClick={() => alert('Reminders coming soon!')}>
          <IcoBell /> Remind me
        </button>
      </div>
      <div className="src-line">
        <span className="src-label"><IcoLink />Source: {srcLabel}</span>
        {detailPath && <a className="det-chip" href={detailPath} onClick={e => e.stopPropagation()}>Details &gt;</a>}
      </div>
    </article>
  )
}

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

// ── Chat overlay ─────────────────────────────────────────────────────────────

type Msg = { role: 'user' | 'assistant' | 'error'; text: string }

function ChatOverlay({ onClose }: { onClose: () => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const msgsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    msgsRef.current?.scrollTo({ top: msgsRef.current.scrollHeight, behavior: 'smooth' })
  }, [msgs])

  async function send() {
    const text = input.trim()
    if (!text || busy) return
    setInput('')
    setMsgs(m => [...m, { role: 'user', text }])
    setBusy(true)
    try {
      const history = msgs
        .filter(m => m.role !== 'error')
        .map(m => ({ role: m.role as 'user' | 'assistant', content: m.text }))
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, session_id: sessionId, history }),
      })
      const data = await res.json() as { reply?: string; error?: string; session_id?: string }
      if (data.session_id) setSessionId(data.session_id)
      if (data.reply) setMsgs(m => [...m, { role: 'assistant', text: data.reply! }])
      else setMsgs(m => [...m, { role: 'error', text: data.error ?? 'Something went wrong.' }])
    } catch {
      setMsgs(m => [...m, { role: 'error', text: 'Could not reach the server. Try again.' }])
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="chat-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="chat-panel">
        <div className="chat-head">
          <strong>Ask Stagebase</strong>
          <button type="button" onClick={onClose}>Close</button>
        </div>
        <div className="chat-msgs" ref={msgsRef}>
          {msgs.length === 0 && (
            <p className="chat-msg assistant">What kind of open mic are you looking for tonight?</p>
          )}
          {msgs.map((m, i) => (
            <p key={i} className={`chat-msg ${m.role}`}>{m.text}</p>
          ))}
          {busy && <p className="chat-msg assistant" style={{ opacity: .5 }}>…</p>}
        </div>
        <div className="chat-foot">
          <input
            type="text"
            placeholder="Ask about open mics…"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && send()}
            disabled={busy}
            autoFocus
          />
          <button type="button" onClick={send} disabled={busy || !input.trim()}>Send</button>
        </div>
      </div>
    </div>
  )
}

// ── Home ─────────────────────────────────────────────────────────────────────

function Home() {
  const { events, cats, series } = Route.useLoaderData()

  // Initialize selectedDate to the first day with events (within 7 days)
  const [selectedDate, setSelectedDate] = useState(() => {
    for (let i = 0; i < 7; i++) {
      const d = todayPlusDays(i)
      if (events.some(e => e.date === d)) return d
    }
    return todayPlusDays(0)
  })
  // scrollSignal: increment to trigger InfiniteStrip.scrollToDate(selectedDate)
  const [scrollSignal, setScrollSignal]   = useState(0)
  const [pickerOpen, setPickerOpen]       = useState(false)
  const [activeCat, setActiveCat] = useState('all')
  const [q, setQ] = useState('')
  const [theme, setTheme] = useState<'system' | 'light' | 'dark'>('system')
  const [chatOpen, setChatOpen] = useState(false)

  // Read theme from localStorage on mount
  useEffect(() => {
    try {
      const t = localStorage.getItem('stagebase-theme')
      if (t === 'light' || t === 'dark') setTheme(t)
    } catch {}
  }, [])

  // Apply theme to <html> and persist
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

  const searching = q.trim() !== ''
  const today = todayPlusDays(0)

  function matchesCat(e: Event) {
    if (activeCat === 'all') return true
    return e.category === activeCat
  }

  // dayCounts: per-date event count for the InfiniteStrip dots
  const dayCounts = useMemo<Record<string, number>>(() => {
    const counts: Record<string, number> = {}
    for (const e of events) {
      if (matchesCat(e) && (!searching || fuzzyScore(q, e) > 0)) {
        counts[e.date] = (counts[e.date] ?? 0) + 1
      }
    }
    return counts
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, activeCat, searching, q])

  const filtered = events
    .filter(e => e.date === selectedDate && matchesCat(e))
    .sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? ''))

  const searchResults = searching
    ? events
        .filter(e => matchesCat(e) && fuzzyScore(q, e) > 0)
        .sort((a, b) => {
          const dc = a.date.localeCompare(b.date)
          return dc !== 0 ? dc : (a.start_time ?? '').localeCompare(b.start_time ?? '')
        })
    : []

  const searchByDate: Record<string, Event[]> = {}
  for (const e of searchResults) {
    if (!searchByDate[e.date]) searchByDate[e.date] = []
    searchByDate[e.date].push(e)
  }

  const selDow = new Date(selectedDate + 'T12:00:00').getDay()
  const dayLabel = selectedDate === today ? 'Tonight' : DAY_LONG[selDow]

  function handlePickerSelect(date: string) {
    setSelectedDate(date)
    setScrollSignal(n => n + 1)
    setPickerOpen(false)
  }

  // Category chips: all + ones that have events in the loaded window
  const catChips: Array<[string, string]> = [['all', 'All']]
  for (const { category } of cats) {
    if (CAT_LABEL[category]) catChips.push([category, CAT_LABEL[category]])
  }

  return (
    <div className="wrap">
      <header className="top">
        <a className="brand mis" data-t="Stagebase" href="/">Stagebase</a>
        <div className="theme" role="group" aria-label="Theme">
          {(['system', 'light', 'dark'] as const).map(v => (
            <button key={v} type="button" data-v={v} aria-pressed={theme === v} onClick={() => setTheme(v)}
              aria-label={`${v} theme`}>
              {v === 'system' ? <IcoMonitor /> : v === 'light' ? <IcoSun /> : <IcoMoon />}
              <span>{v === 'system' ? 'System' : v === 'light' ? 'Light' : 'Dark'}</span>
            </button>
          ))}
        </div>
      </header>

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
          {catChips.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={activeCat === k} onClick={() => setActiveCat(k)}>
              {label}
            </button>
          ))}
        </nav>
      </section>

      <main className="grid">
        {searching ? (
          searchResults.length === 0
            ? <p className="empty">No results for &ldquo;{q}&rdquo;</p>
            : Object.entries(searchByDate).map(([date, dayEvts]) => (
                <Fragment key={date}>
                  <h2 className="search-date">{formatSearchDate(date)}</h2>
                  {dayEvts.map((e, i) => <EventCard key={e.id} event={e} idx={i} />)}
                </Fragment>
              ))
        ) : (
          filtered.length === 0
            ? <p className="empty">{events.length > 0 ? 'No open mics this day' : 'Nothing here yet'}</p>
            : filtered.map((e, i) => <EventCard key={e.id} event={e} idx={i} />)
        )}
      </main>

      <button className="ask" type="button" onClick={() => setChatOpen(true)}>
        <IcoChat />Ask
      </button>

      {chatOpen && <ChatOverlay onClose={() => setChatOpen(false)} />}

      {pickerOpen && (
        <MonthPicker
          series={series}
          activeCat={activeCat}
          selectedDate={selectedDate}
          onSelect={handlePickerSelect}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  )
}
