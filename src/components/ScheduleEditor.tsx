/**
 * ScheduleEditor — shared between:
 *   D (host schedule page): embedded directly in the page
 *   C (list-your-mic step 1): opened in a BottomSheet
 *
 * Props:
 *   initial   – existing ScheduleRule to pre-fill, or null for new
 *   onSave    – called with the resulting rule
 *   saving    – true while save is in flight
 */

import { useState } from 'react'
import {
  describeSchedule,
  upcomingOccurrences,
  type ScheduleRule,
  type WeeklyRule,
  type MonthlyWeekdayRule,
  type MonthlyDateRule,
  type OneoffRule,
} from '../lib/schedule'
import { Stepper } from './Stepper'
import { ChipGrid, DAYS_OF_WEEK } from './ChipGrid'
import { PrimaryButton } from './PrimaryButton'

// ── Day-of-week conversion (number[] ↔ Set<string>) ──────────────────────────

const DOW_KEYS = ['sun','mon','tue','wed','thu','fri','sat'] as const
const DOW_INDEX: Record<string, number> = {
  sun:0, mon:1, tue:2, wed:3, thu:4, fri:5, sat:6,
}

function daysToSet(days: number[]): Set<string> {
  return new Set(days.map(d => DOW_KEYS[d]))
}

function setToDays(s: Set<string>): number[] {
  return [...s].map(v => DOW_INDEX[v]).sort((a, b) => a - b)
}

// ── Helpers ───────────────────────────────────────────────────────────────────

type RepeatKind = 'weekly' | 'monthly' | 'oneoff'

function todayStr(): string {
  return new Date().toISOString().slice(0, 10)
}

function defaultWeekly(): WeeklyRule {
  return {
    kind: 'weekly', everyWeeks: 1,
    days: [0], startDate: todayStr(),
    startTime: '19:00', signupTime: '18:30',
  }
}
function defaultMonthlyWkd(): MonthlyWeekdayRule {
  return {
    kind: 'monthly', everyMonths: 1, by: 'weekday',
    weeks: [1], day: 0,
    startTime: '19:00', signupTime: '18:30',
  }
}
function defaultMonthlyDate(): MonthlyDateRule {
  return {
    kind: 'monthly', everyMonths: 1, by: 'date',
    dates: [1],
    startTime: '19:00', signupTime: '18:30',
  }
}
function defaultOneoff(): OneoffRule {
  return { kind: 'oneoff', dates: [], startTime: '19:00', signupTime: '18:30' }
}

function getKind(r: ScheduleRule): RepeatKind {
  if (r.kind === 'weekly') return 'weekly'
  if (r.kind === 'oneoff') return 'oneoff'
  return 'monthly'
}

// ── Live summary ──────────────────────────────────────────────────────────────

function ScheduleSummary({ rule }: { rule: ScheduleRule }) {
  const today = todayStr()
  const upcoming = upcomingOccurrences(rule, [], null, today, 4)
  const desc = describeSchedule(rule)
  const datesStr = upcoming
    .filter(o => o.status === 'on')
    .slice(0, 4)
    .map(o => {
      const d = new Date(o.date + 'T12:00:00Z')  // noon UTC = same calendar day in Phoenix
      return d.toLocaleDateString('en-US', {
        timeZone: 'America/Phoenix', weekday: 'short', month: 'short', day: 'numeric',
      })
    })
    .join(' · ')
  return (
    <div className="hc-sum">
      <b>{desc}</b>
      {datesStr && <span>Next: {datesStr}</span>}
    </div>
  )
}

// ── Week chips (1st/2nd/3rd/4th/Last) ────────────────────────────────────────

const WEEKS_ITEMS = [
  { value: '1', label: '1st' },
  { value: '2', label: '2nd' },
  { value: '3', label: '3rd' },
  { value: '4', label: '4th' },
  { value: '-1', label: 'Last' },
]

// ── Main component ────────────────────────────────────────────────────────────

interface ScheduleEditorProps {
  initial: ScheduleRule | null
  onSave:  (rule: ScheduleRule) => void
  saving:  boolean
}

export function ScheduleEditor({ initial, onSave, saving }: ScheduleEditorProps) {
  const [kind, setKind] = useState<RepeatKind>(
    initial ? getKind(initial) : 'weekly',
  )
  const [weekly,      setWeekly]      = useState<WeeklyRule>(
    initial?.kind === 'weekly' ? initial : defaultWeekly(),
  )
  const [monthlyWkd,  setMonthlyWkd]  = useState<MonthlyWeekdayRule>(
    initial?.kind === 'monthly' && initial.by === 'weekday'
      ? initial : defaultMonthlyWkd(),
  )
  const [monthlyDate, setMonthlyDate] = useState<MonthlyDateRule>(
    initial?.kind === 'monthly' && initial.by === 'date'
      ? initial : defaultMonthlyDate(),
  )
  const [oneoff,      setOneoff]      = useState<OneoffRule>(
    initial?.kind === 'oneoff' ? initial : defaultOneoff(),
  )
  const [monthlyBy,   setMonthlyBy]   = useState<'weekday' | 'date'>(
    initial?.kind === 'monthly' ? initial.by : 'weekday',
  )

  function currentRule(): ScheduleRule {
    if (kind === 'weekly') return weekly
    if (kind === 'oneoff') return oneoff
    return monthlyBy === 'weekday' ? monthlyWkd : monthlyDate
  }

  // Keep times in sync across sub-states
  function updateTimes(startTime: string, signupTime: string) {
    setWeekly(w     => ({ ...w, startTime, signupTime }))
    setMonthlyWkd(m => ({ ...m, startTime, signupTime }))
    setMonthlyDate(m => ({ ...m, startTime, signupTime }))
    setOneoff(o     => ({ ...o, startTime, signupTime }))
  }

  const rule = currentRule()

  // ── One-off date input ──────────────────────────────────────────────────────
  const [addDateVal, setAddDateVal] = useState('')
  function addOneoffDate() {
    const v = addDateVal.trim()
    if (!v || oneoff.dates.includes(v)) return
    setOneoff(o => ({ ...o, dates: [...o.dates, v].sort() }))
    setAddDateVal('')
  }

  return (
    <div className="hc-editor">
      {/* Repeats */}
      <span className="hc-lab">Repeats</span>
      <div className="hc-opts">
        {(['weekly','monthly','oneoff'] as RepeatKind[]).map(k => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className="hc-opt"
          >
            {k === 'oneoff' ? 'One-off dates'
              : k.charAt(0).toUpperCase() + k.slice(1)}
          </button>
        ))}
      </div>

      {/* ── Weekly ── */}
      {kind === 'weekly' && <>
        <span className="hc-lab">Every</span>
        <div className="hc-stepper-row">
          <Stepper
            value={weekly.everyWeeks}
            min={1} max={12}
            onChange={v => setWeekly(w => ({ ...w, everyWeeks: v }))}
          />
          <span className="hc-unit">week{weekly.everyWeeks !== 1 ? 's' : ''}</span>
        </div>

        <span className="hc-lab">On</span>
        <ChipGrid
          items={DAYS_OF_WEEK}
          selected={daysToSet(weekly.days)}
          onToggle={v => {
            const s = daysToSet(weekly.days)
            if (s.has(v)) { if (s.size > 1) s.delete(v) } else s.add(v)
            setWeekly(w => ({ ...w, days: setToDays(s) }))
          }}
          cols={7}
        />
      </>}

      {/* ── Monthly ── */}
      {kind === 'monthly' && <>
        <span className="hc-lab">Every</span>
        <div className="hc-stepper-row">
          <Stepper
            value={monthlyBy === 'weekday' ? monthlyWkd.everyMonths : monthlyDate.everyMonths}
            min={1} max={12}
            onChange={v => {
              setMonthlyWkd(m => ({ ...m, everyMonths: v }))
              setMonthlyDate(m => ({ ...m, everyMonths: v }))
            }}
          />
          <span className="hc-unit">
            month{(monthlyBy === 'weekday' ? monthlyWkd.everyMonths : monthlyDate.everyMonths) !== 1 ? 's' : ''}
          </span>
        </div>

        <span className="hc-lab">By</span>
        <div className="hc-opts">
          {(['weekday','date'] as const).map(by => (
            <button
              key={by}
              type="button"
              aria-pressed={monthlyBy === by}
              onClick={() => setMonthlyBy(by)}
              className="hc-opt"
            >
              {by === 'weekday' ? 'Weekday' : 'Date'}
            </button>
          ))}
        </div>

        {monthlyBy === 'weekday' && <>
          <span className="hc-lab">Which weeks<small> pick any</small></span>
          <ChipGrid
            items={WEEKS_ITEMS}
            selected={new Set(monthlyWkd.weeks.map(String))}
            onToggle={v => {
              const n = Number(v) as 1|2|3|4|-1
              const ws = monthlyWkd.weeks.includes(n)
                ? monthlyWkd.weeks.filter(x => x !== n)
                : [...monthlyWkd.weeks, n]
              setMonthlyWkd(m => ({ ...m, weeks: ws.length ? ws : [n] }))
            }}
            cols={5}
          />

          <span className="hc-lab">Which day</span>
          <ChipGrid
            items={DAYS_OF_WEEK}
            selected={new Set([DOW_KEYS[monthlyWkd.day]])}
            onToggle={v => setMonthlyWkd(m => ({ ...m, day: DOW_INDEX[v] }))}
            cols={7}
          />
        </>}

        {monthlyBy === 'date' && <>
          <span className="hc-lab">Which dates<small> pick any</small></span>
          <div className="hc-dategrid">
            {[...Array.from({ length: 31 }, (_, i) => i + 1), -1].map(d => (
              <button
                key={d}
                type="button"
                aria-pressed={monthlyDate.dates.includes(d)}
                onClick={() => {
                  const ds = monthlyDate.dates.includes(d)
                    ? monthlyDate.dates.filter(x => x !== d)
                    : [...monthlyDate.dates, d]
                  setMonthlyDate(m => ({ ...m, dates: ds.length ? ds : [d] }))
                }}
                className="hc-opt hc-opt--sm"
              >
                {d === -1 ? 'Last' : d}
              </button>
            ))}
          </div>
        </>}
      </>}

      {/* ── One-off ── */}
      {kind === 'oneoff' && <>
        <span className="hc-lab">Dates</span>
        <div className="hc-oneoff-row">
          <input
            type="date"
            value={addDateVal}
            onChange={e => setAddDateVal(e.target.value)}
            style={{ fontSize: 16 }}
            aria-label="Add date"
          />
          <button
            type="button"
            className="hc-adddate"
            onClick={addOneoffDate}
          >
            Add
          </button>
        </div>
        {oneoff.dates.length > 0 && (
          <ul className="hc-oneoff-list">
            {oneoff.dates.map(d => (
              <li key={d}>
                <span>{d}</span>
                <button
                  type="button"
                  className="hc-removedate"
                  onClick={() => setOneoff(o => ({ ...o, dates: o.dates.filter(x => x !== d) }))}
                  aria-label={`Remove ${d}`}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </>}

      {/* Times — always shown */}
      <div className="hc-row2">
        <div>
          <label className="hc-lab" htmlFor="hc-starts">Starts</label>
          <input
            id="hc-starts"
            type="time"
            value={rule.startTime}
            onChange={e => updateTimes(e.target.value, rule.signupTime)}
            style={{ fontSize: 16 }}
          />
        </div>
        <div>
          <label className="hc-lab" htmlFor="hc-signup">Sign-up</label>
          <input
            id="hc-signup"
            type="time"
            value={rule.signupTime}
            onChange={e => updateTimes(rule.startTime, e.target.value)}
            style={{ fontSize: 16 }}
          />
        </div>
      </div>

      {/* Live summary */}
      <ScheduleSummary rule={rule} />

      <PrimaryButton
        mt
        onClick={() => onSave(currentRule())}
        disabled={saving}
      >
        {saving ? 'Saving…' : 'Save schedule'}
      </PrimaryButton>
    </div>
  )
}
