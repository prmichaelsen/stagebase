/**
 * InfiniteStrip — sideways-scrolling day strip for Stagebase.
 *
 * Starts at today, no past days, scrolls right forever. Tiles snap per day.
 * Floating arrows scroll 3 days. Month button opens the picker sheet.
 * Dot counts come from loaded events (60-day window) or series RRULE beyond that.
 */
import { useEffect, useRef, useState, useMemo } from 'react'
import type { Series } from '../utils/types'
import {
  todayStr, addDaysToStr, dowOfStr, parseByday,
  formatMonthLabel, MONTH_SHORT, DAY_SHORT, DAY_LONG,
} from '../utils/calendarUtils'

// ── Icons ─────────────────────────────────────────────────────────────────────

const IcoChevL = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
    strokeLinecap="round" strokeLinejoin="round">
    <path d="m15 18-6-6 6-6"/>
  </svg>
)
const IcoChevR = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
    strokeLinecap="round" strokeLinejoin="round">
    <path d="m9 18 6-6-6-6"/>
  </svg>
)
const IcoCal = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6"
    strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 2v4"/><path d="M16 2v4"/>
    <rect width="18" height="18" x="3" y="4" rx="2"/>
    <path d="M3 10h18"/>
  </svg>
)

// ── Helpers ───────────────────────────────────────────────────────────────────

const WINDOW_DAYS = 60

function seriesCountForDow(series: Series[], dow: number, activeCat: string): number {
  return series.filter(s =>
    s.status === 'active' &&
    (activeCat === 'all' || s.category === activeCat) &&
    parseByday(s.rrule ?? '').includes(dow)
  ).length
}

// ── Props ─────────────────────────────────────────────────────────────────────

interface Props {
  series: Series[]
  activeCat: string
  searching: boolean
  /** Counts per date from the loaded event window (computed by parent). */
  dayCounts: Record<string, number>
  selectedDate: string
  /**
   * Increment this counter to trigger a programmatic scroll to selectedDate.
   * slot 1 = today (scroll to start), slot 2 = other date (land in second slot).
   */
  scrollSignal: number
  onSelectDate: (date: string) => void
  onOpenPicker: () => void
}

// ── Component ─────────────────────────────────────────────────────────────────

export function InfiniteStrip({
  series, activeCat, searching, dayCounts, selectedDate,
  scrollSignal, onSelectDate, onOpenPicker,
}: Props) {
  const today = useMemo(() => todayStr(), [])
  const stripRef = useRef<HTMLElement>(null)
  const rafRef   = useRef<number | null>(null)

  const [numDays, setNumDays]       = useState(60)
  const [leftmostIdx, setLeftmostIdx] = useState(0)

  const days = useMemo(
    () => Array.from({ length: numDays }, (_, i) => addDaysToStr(today, i)),
    [today, numDays],
  )

  function getTileW(): number {
    return (stripRef.current?.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0
  }

  function getCount(date: string): number {
    const windowEnd = addDaysToStr(today, WINDOW_DAYS - 1)
    if (date <= windowEnd || searching) return dayCounts[date] ?? 0
    return seriesCountForDow(series, dowOfStr(date), activeCat)
  }

  // Passive scroll listener → update leftmostIdx + load more
  useEffect(() => {
    const el = stripRef.current
    if (!el) return
    function onScroll() {
      if (rafRef.current) return
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null
        if (!el) return
        const tileW = getTileW()
        if (!tileW) return
        const idx = Math.round(el.scrollLeft / tileW)
        setLeftmostIdx(idx)
        if (el.scrollLeft + el.clientWidth > el.scrollWidth - tileW * 7) {
          setNumDays(n => n + 28)
        }
      })
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScroll)
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, []) // mount only; closure uses refs

  // Extend days array when selectedDate is beyond the current window
  useEffect(() => {
    const idx = days.indexOf(selectedDate)
    if (idx >= 0) return
    const msPerDay = 86400000
    const daysOut = Math.round(
      (new Date(selectedDate + 'T12:00:00').getTime() -
       new Date(today + 'T12:00:00').getTime()) / msPerDay
    )
    if (daysOut > 0 && daysOut >= numDays) setNumDays(daysOut + 14)
  }, [selectedDate, numDays])

  // Scroll to selectedDate when scrollSignal increments
  useEffect(() => {
    if (scrollSignal === 0) return
    const idx = days.indexOf(selectedDate)
    if (idx < 0) return  // not ready yet; extension effect will trigger re-run
    const tileW = getTileW()
    if (!tileW) return
    // today lands at slot 1 (scroll = 0); other date lands at slot 2 (scroll = idx-1 tiles)
    const targetScroll = Math.max(0, idx - (selectedDate === today ? 0 : 1)) * tileW
    stripRef.current?.scrollTo({ left: targetScroll, behavior: 'smooth' })
  }, [scrollSignal, days])

  const leftmostDate = days[leftmostIdx] ?? today
  const monthLabel   = formatMonthLabel(leftmostDate)
  const showLeft     = leftmostIdx > 0
  const showTodayBtn = leftmostIdx > 0 || selectedDate !== today

  function backToToday() {
    onSelectDate(today)
    setLeftmostIdx(0)
    stripRef.current?.scrollTo({ left: 0, behavior: 'smooth' })
  }

  return (
    <>
      <div className="mrow">
        <button className="month-btn" type="button" aria-haspopup="dialog" onClick={onOpenPicker}>
          <IcoCal />
          <span>{monthLabel}</span>
          <IcoChevR />
        </button>
        {showTodayBtn && (
          <button className="today-btn" type="button" onClick={backToToday}>
            Back to today
          </button>
        )}
      </div>
      <div className="stripwrap">
        {showLeft && <div className="fade fade-l" aria-hidden="true" />}
        {showLeft && (
          <button className="arr arr-l" type="button" aria-label="Back 3 days"
            onClick={() => stripRef.current?.scrollBy({ left: -getTileW() * 3, behavior: 'smooth' })}>
            <IcoChevL />
          </button>
        )}
        <nav
          className="strip"
          ref={stripRef as React.RefObject<HTMLElement>}
          aria-label="Days"
        >
          {days.map((date, i) => {
            const dow  = dowOfStr(date)
            const dn   = parseInt(date.slice(8), 10) // day number 1-31
            const isFirst = dn === 1
            const count = getCount(date)
            const dw    = i === 0 ? 'Today' : DAY_SHORT[dow]
            return (
              <button key={date} type="button"
                className={'day' + (isFirst ? ' m1' : '')}
                aria-pressed={date === selectedDate}
                aria-label={`${DAY_LONG[dow]} ${dn}, ${count} ${count === 1 ? 'event' : 'events'}`}
                onClick={() => onSelectDate(date)}>
                {isFirst && (
                  <span className="mo">
                    {MONTH_SHORT[parseInt(date.slice(5, 7), 10) - 1]}
                  </span>
                )}
                <span className="dw">{dw}</span>
                <span className="dn">{dn}</span>
                <span className="dots">
                  {Array.from({ length: Math.min(count, 3) }, (_, j) => <i key={j} />)}
                </span>
              </button>
            )
          })}
        </nav>
        <div className="fade fade-r" aria-hidden="true" />
        <button className="arr arr-r" type="button" aria-label="Forward 3 days"
          onClick={() => stripRef.current?.scrollBy({ left: getTileW() * 3, behavior: 'smooth' })}>
          <IcoChevR />
        </button>
      </div>
    </>
  )
}
