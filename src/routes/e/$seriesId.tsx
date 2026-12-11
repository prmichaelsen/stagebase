import { createFileRoute, useRouter } from '@tanstack/react-router'
import { getSeriesDetailFn } from '../../utils/serverFns'
import type { Event, Series } from '../../utils/types'

export const Route = createFileRoute('/e/$seriesId')({
  loader: async ({ params }) =>
    getSeriesDetailFn({ data: { seriesId: params.seriesId } }),
  head: ({ loaderData }) => {
    const series = loaderData?.series
    if (!series) return {}
    const title = `${series.name} · Stagebase`
    const desc = series.description ??
      `Open mic at ${series.venue_name ?? 'Valley venue'}. Find open mics at stagebase.app.`
    // Content hash for OG URL busting when series changes
    const v = String(series.updated_at)
    const ogImage = `https://stagebase.app/og/e/${series.id}?v=${v}`
    return {
      meta: [
        { title },
        { name: 'description', content: desc },
        { property: 'og:title', content: title },
        { property: 'og:description', content: desc },
        { property: 'og:image', content: ogImage },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:url', content: `https://stagebase.app/e/${series.id}` },
        { name: 'twitter:card', content: 'summary_large_image' },
      ],
    }
  },
  component: EventDetail,
})

// ── Constants ────────────────────────────────────────────────────────────────

const CAT_LABEL: Record<string, string> = {
  comedy_mic: 'Comedy', music_mic: 'Music', blues_jam: 'Blues jam',
  open_jam: 'Open jam', singer_songwriter: 'Songwriter', poetry_mic: 'Poetry',
  jazz_jam: 'Jazz jam', acoustic_night: 'Acoustic', other: 'Other',
}

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const RRULE_DAY: Record<string, string> = {
  MO: 'Monday', TU: 'Tuesday', WE: 'Wednesday', TH: 'Thursday',
  FR: 'Friday', SA: 'Saturday', SU: 'Sunday',
}

const STATUS_LABEL: Record<string, string> = {
  confirmed: 'Confirmed', likely: 'Likely', unverified: 'Unverified', cancelled: 'Cancelled',
}

const STATUS_DESC: Record<string, string> = {
  confirmed: 'The venue lists this on its own site or calendar, recently checked.',
  likely: 'We found it on a listing site and it looks consistent.',
  unverified: 'We found this on a listing site but have not checked the primary source.',
  cancelled: 'This event has been cancelled or the venue has closed.',
}

// ── SVG icons ────────────────────────────────────────────────────────────────

const IcoBack    = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
const IcoShare   = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2v13"/><path d="m16 6-4-4-4 4"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/></svg>
const IcoPin     = () => <svg viewBox="0 0 24 24" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" stroke="currentColor"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>
const IcoCal     = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><path d="M21 13V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8"/><path d="M3 10h18"/><path d="M16 19h6"/><path d="M19 16v6"/></svg>
const IcoBell    = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/></svg>
const IcoExtLink = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>
const IcoLink    = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
const IcoChat    = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>

const StatusIcon = ({ st }: { st: string }) => {
  if (st === 'confirmed') return <svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" fill="currentColor"/></svg>
  if (st === 'likely')    return <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="8" cy="8" r="6"/><path d="M8 2a6 6 0 0 0 0 12Z" fill="currentColor"/></svg>
  return <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="2.6 2.2"><circle cx="8" cy="8" r="6"/></svg>
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function fmtTime(t: string): string {
  const [h, m] = t.split(':').map(Number)
  const ap = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 || 12
  return `${h12}:${String(m).padStart(2, '0')} ${ap}`
}

function fmtDate(d: string): string {
  const dt = new Date(d + 'T12:00:00')
  return `${DAY_SHORT[dt.getDay()]} ${MONTH_SHORT[dt.getMonth()]} ${dt.getDate()}`
}

function rruleRecurrenceLabel(rrule: string | null): string | null {
  if (!rrule) return null
  // RRULE:FREQ=WEEKLY;BYDAY=TH or just FREQ=WEEKLY;BYDAY=TH
  const r = rrule.replace(/^RRULE:/, '')
  const freq = r.match(/FREQ=(\w+)/)?.[1]
  const byday = r.match(/BYDAY=([A-Z,]+)/)?.[1]
  if (freq === 'WEEKLY' && byday) {
    const days = byday.split(',').map(d => RRULE_DAY[d] ?? d).join(', ')
    return `Every ${days}`
  }
  if (freq === 'WEEKLY') return 'Every week'
  if (freq === 'MONTHLY') return 'Monthly'
  return null
}

function sourceType(url: string): string {
  if (!url) return 'Listing site'
  const lower = url.toLowerCase()
  if (lower.includes('eventbrite')) return 'Eventbrite'
  if (lower.includes('badslava') || lower.includes('openmiclisting') ||
      lower.includes('openmic.io') || lower.includes('gigtown')) return 'Listing site'
  return 'Venue website'
}

function fmtCheckedDate(ts: number | null): string {
  if (!ts) return 'not yet checked'
  const d = new Date(ts * 1000)
  return `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
}

// ── ChatOverlay (reused from home; minimal inline version) ───────────────────

import { useState, useRef, useEffect } from 'react'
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
      const history = msgs.filter(m => m.role !== 'error')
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
    } finally { setBusy(false) }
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
          <input type="text" placeholder="Ask about open mics…" value={input}
            onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()}
            disabled={busy} autoFocus />
          <button type="button" onClick={send} disabled={busy || !input.trim()}>Send</button>
        </div>
      </div>
    </div>
  )
}

// ── EventDetail ──────────────────────────────────────────────────────────────

function NotFound() {
  return (
    <div className="wrap" style={{ paddingTop: 40 }}>
      <a href="/" style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 800, fontSize: 14, textTransform: 'uppercase', letterSpacing: 1, textDecoration: 'none' }}>
        <IcoBack /> All events
      </a>
      <p style={{ marginTop: 32, fontFamily: '"Archivo Black", sans-serif', fontSize: 24, textTransform: 'uppercase' }}>
        Event not found
      </p>
    </div>
  )
}

function EventDetail() {
  const { series, upcoming } = Route.useLoaderData()
  const [chatOpen, setChatOpen] = useState(false)

  if (!series) return <NotFound />

  const nextEvent = upcoming[0]
  const status = nextEvent?.status ?? 'unverified'
  const catLabel = CAT_LABEL[series.category] ?? series.category
  const recLabel = rruleRecurrenceLabel(series.rrule)

  // Upcoming events (skip the first one; show the rest as "next dates")
  const futureDates = upcoming.slice(1, 4)

  // Source information
  const srcType = sourceType(series.source_url)
  const checkedDate = fmtCheckedDate(series.last_confirmed_at)

  // Calendar link for the next event
  const calLink = nextEvent ? `/api/events/${nextEvent.id}/gcal` : null

  return (
    <div className="wrap">
      {/* Header */}
      <header className="top">
        <a className="brand mis" data-t="Stagebase" href="/">Stagebase</a>
        <span className="ey">Valley open mics</span>
      </header>

      {/* Breadcrumb */}
      <nav className="det-crumb">
        <a href="/">
          <IcoBack />All events
        </a>
        <button
          type="button"
          className="det-share"
          aria-label="Share"
          onClick={() => {
            const url = window.location.href
            if (navigator.share) {
              navigator.share({ title: series.name, url }).catch(() => {})
            } else {
              navigator.clipboard?.writeText(url).catch(() => {})
            }
          }}
        >
          <IcoShare />
        </button>
      </nav>

      {/* Hero poster */}
      <section className="det-hero">
        <span className="det-hero-b1" aria-hidden />
        <span className="det-hero-b2" aria-hidden />
        <span className="cat">{catLabel}</span>
        <h1>{series.name}</h1>
        {nextEvent && (
          <div className="det-when">
            {fmtDate(nextEvent.date)}{nextEvent.start_time ? ` · ${fmtTime(nextEvent.start_time)}` : ''}
          </div>
        )}
        {recLabel && <div className="det-rec">{recLabel}</div>}
      </section>

      <div className="det-body">
        {/* Actions */}
        <div className="det-acts">
          {calLink ? (
            <a className="det-btn det-btn-pri" href={calLink} target="_blank" rel="noreferrer">
              <IcoCal />Add to calendar
            </a>
          ) : (
            <span className="det-btn det-btn-pri det-btn-disabled">
              <IcoCal />Add to calendar
            </span>
          )}
          <button type="button" className="det-btn" onClick={() => alert('Reminders coming soon!')}>
            <IcoBell />Remind me
          </button>
        </div>

        {/* Facts */}
        <div className="det-facts">
          {(series.venue_name || series.venue_address) && (
            <div className="det-fact">
              <IcoPin />
              <span>
                {series.venue_name && <b>{series.venue_name}</b>}
                {series.venue_address && (
                  <>{series.venue_name ? ' · ' : ''}{series.venue_address}
                    {series.venue_city ? `, ${series.venue_city}` : ''}
                  </>
                )}
                {!series.venue_address && series.venue_city && (
                  <>{series.venue_name ? ' · ' : ''}{series.venue_city}</>
                )}
              </span>
            </div>
          )}
        </div>

        {/* Description */}
        {series.description && (
          <p className="det-desc">{series.description}</p>
        )}

        {/* Tags */}
        {series.tags.length > 0 && (
          <div className="tags">
            {series.tags.map(tag => <span key={tag}>{tag}</span>)}
          </div>
        )}

        {/* Source box */}
        <section className="src-box">
          <h2>
            Where this comes from
            <span className="status">
              <StatusIcon st={status} />
              {STATUS_LABEL[status] ?? status}
            </span>
          </h2>
          <p className="src-why">{STATUS_DESC[status] ?? ''}</p>
          <a
            className="src-lk"
            href={series.source_url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <IcoExtLink />
            {series.source_url.replace(/^https?:\/\//, '').replace(/\/$/, '')}
          </a>
          <div className="src-meta">
            {srcType}{series.last_confirmed_at ? ` · checked ${checkedDate}` : ' · not yet checked'}
          </div>
        </section>

        {/* Next dates */}
        {futureDates.length > 0 && (
          <section className="det-more">
            <h2>Next dates</h2>
            <ul>
              {futureDates.map(e => (
                <li key={e.id}>
                  {fmtDate(e.date)}
                  <span>{e.start_time ? fmtTime(e.start_time) : 'TBA'}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Report */}
        <a
          className="det-report"
          href={`mailto:hi@stagebase.app?subject=Something+wrong+with+${encodeURIComponent(series.name)}`}
        >
          Something wrong? Tell us
        </a>
      </div>

      {/* Ask button */}
      <button className="ask" type="button" onClick={() => setChatOpen(true)}>
        <IcoChat />Ask
      </button>

      {chatOpen && <ChatOverlay onClose={() => setChatOpen(false)} />}
    </div>
  )
}
