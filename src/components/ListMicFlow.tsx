/**
 * ListMicFlow — three-step "List your mic" flow (screens 7, 7b/7c/7d/7e, 7f).
 *
 * Manages step state and shared form data. Renders:
 *   Step 1: Basics (name, venue, kind, schedule)
 *   Step 2: Details — "Fill in the form" or "Just describe it"
 *   Step 3: Contact info and proof of ownership
 *   Done: success state
 *
 * Types exported here are used by DetailsForm and ParsedDetails.
 */

import { useState } from 'react'
import { DetailsForm } from './DetailsForm'
import { DescribeIt } from './DescribeIt'
import { ParsedDetails } from './ParsedDetails'
import { ScheduleEditorSheet } from './ScheduleEditorSheet'
import { DoneState } from './DoneState'
import { PrimaryButton } from './PrimaryButton'
import { Field } from './Field'
import { type ScheduleRule, describeSchedule } from '../lib/schedule'
import { fmtTime } from '../lib/dates'

// ── Shared types ──────────────────────────────────────────────────────────────

export interface ListingDetails {
  description: string
  costKind: 'free' | 'cover' | 'purchase'
  coverAmount?: number
  purchaseText?: string
  setMinutes?: number
  setSongs?: number
  bringer: boolean
  bringerCount?: number
  bucket: boolean
  clean: boolean
  doBetter: boolean
  notes: string
  rawDescription?: string
}

export interface ParsedListing {
  when?: string
  description?: string
  cost?: string
  setLength?: string
  bringer?: string
  clean?: string
  doBetter?: string
  otherNotes?: string
  rawDescription?: string
  [key: string]: string | undefined
}

const CATEGORIES = ['Comedy', 'Music', 'Poetry', 'Open jam', 'Variety'] as const
type Category = typeof CATEGORIES[number]

function defaultDetails(): ListingDetails {
  return {
    description: '', costKind: 'free', setMinutes: undefined, setSongs: undefined,
    bringer: false, bucket: false, clean: false, doBetter: false, notes: '',
  }
}

function IcoCal() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" width="22" height="22">
      <rect width="18" height="18" x="3" y="4" rx="2" />
      <path d="M16 2v4" /><path d="M8 2v4" /><path d="M3 10h18" />
    </svg>
  )
}

function IcoBack() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" width="20" height="20">
      <path d="m15 18-6-6 6-6" />
    </svg>
  )
}

type Step = 1 | 2 | 3 | 'done'
type DetailsMode = 'form' | 'describe' | 'parsed'

// ── Step 1: Basics ────────────────────────────────────────────────────────────

function Step1({
  name, venue, category, schedule,
  setName, setVenue, setCategory, setSchedule,
  onNext,
}: {
  name: string; venue: string; category: Category; schedule: ScheduleRule | null
  setName: (v: string) => void; setVenue: (v: string) => void
  setCategory: (v: Category) => void; setSchedule: (v: ScheduleRule) => void
  onNext: () => void
}) {
  const [showEditor, setShowEditor] = useState(false)
  const schedDesc = schedule ? describeSchedule(schedule) : null

  return (
    <>
      <p className="lmf-sub">You host it, so you can list it now and edit it any time.</p>

      <Field label="Name of the mic" id="lmf-name">
        <input
          id="lmf-name" className="fb-input" value={name}
          onChange={e => setName(e.target.value)}
          placeholder="e.g. Laugh Lab Tuesdays"
          style={{ fontSize: '16px' }}
        />
      </Field>

      <Field label="Venue" id="lmf-venue">
        <input
          id="lmf-venue" className="fb-input" value={venue}
          onChange={e => setVenue(e.target.value)}
          placeholder="e.g. The Hidden House, Phoenix"
          style={{ fontSize: '16px' }}
        />
      </Field>

      <span className="fb-label">What kind</span>
      <div className="fb-chips">
        {CATEGORIES.map(c => (
          <button key={c} type="button"
            className={`fb-chip${category === c ? ' on' : ''}`}
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
          >{c}</button>
        ))}
      </div>

      <span className="fb-label">When</span>
      <button type="button" className="lmf-way" onClick={() => setShowEditor(true)}>
        <IcoCal />
        <div>
          <b>{schedDesc ?? 'Set the schedule'}</b>
          <span>
            {schedule
              ? (schedule.signupTime
                  ? `Sign-up ${fmtTime(schedule.signupTime)}. Tap to change.`
                  : 'Tap to change.')
              : 'Tap to set the recurring schedule.'}
          </span>
        </div>
      </button>

      <PrimaryButton
        onClick={onNext}
        disabled={!name.trim() || !venue.trim() || !schedule}
        className="pri-btn--mt"
      >
        Next
      </PrimaryButton>

      {showEditor && (
        <ScheduleEditorSheet
          rule={schedule}
          onChange={r => { setSchedule(r); setShowEditor(false) }}
          onClose={() => setShowEditor(false)}
        />
      )}
    </>
  )
}

// ── Step 3: Contact ───────────────────────────────────────────────────────────

type ProveMethod = 'code' | 'venue_email'
type CheckInPref = 'email' | 'text' | 'both'

function Step3({
  onSubmit,
}: {
  onSubmit: (data: {
    hostName: string; hostEmail: string; hostPhone: string
    checkInPref: CheckInPref; proveMethod: ProveMethod
  }) => void
}) {
  const [hostName, setHostName] = useState('')
  const [hostEmail, setHostEmail] = useState('')
  const [hostPhone, setHostPhone] = useState('')
  const [pref, setPref] = useState<CheckInPref>('email')
  const [proveMethod, setProveMethod] = useState<ProveMethod>('code')
  const [submitting, setSubmitting] = useState(false)

  const PREFS: { key: CheckInPref; label: string }[] = [
    { key: 'email', label: 'Email' },
    { key: 'text',  label: 'Text' },
    { key: 'both',  label: 'Both' },
  ]

  const PROVE: { key: ProveMethod; label: string; sub: string }[] = [
    { key: 'code',        label: 'Post a code', sub: 'Put a short code on the mic’s Instagram, Facebook, X, Bluesky or website.' },
    { key: 'venue_email', label: 'Email from the venue', sub: 'We send a link to an address at the venue’s own website.' },
  ]

  function handleSubmit() {
    if (!hostName.trim() || !hostEmail.trim()) return
    setSubmitting(true)
    onSubmit({ hostName, hostEmail, hostPhone, checkInPref: pref, proveMethod })
  }

  return (
    <>
      <Field label="Your name" id="lmf-hname">
        <input id="lmf-hname" className="fb-input" value={hostName}
          onChange={e => setHostName(e.target.value)}
          style={{ fontSize: '16px' }} />
      </Field>

      <Field label="Your email" hint="we send your sign-in link here" id="lmf-hemail">
        <input id="lmf-hemail" type="email" className="fb-input" value={hostEmail}
          onChange={e => setHostEmail(e.target.value)}
          style={{ fontSize: '16px' }} />
      </Field>

      <Field label="Your phone" hint="optional, for texts" id="lmf-hphone">
        <input id="lmf-hphone" type="tel" className="fb-input" value={hostPhone}
          onChange={e => setHostPhone(e.target.value)}
          style={{ fontSize: '16px' }} />
      </Field>

      <span className="fb-label">Weekly check-in by</span>
      <div className="fb-chips">
        {PREFS.map(p => (
          <button key={p.key} type="button"
            className={`fb-chip${pref === p.key ? ' on' : ''}`}
            aria-pressed={pref === p.key}
            onClick={() => setPref(p.key)}
          >{p.label}</button>
        ))}
      </div>

      <span className="fb-label">Prove it&apos;s yours</span>
      {PROVE.map(opt => (
        <button key={opt.key} type="button"
          className={`lmf-way${proveMethod === opt.key ? ' lmf-way--on' : ''}`}
          aria-pressed={proveMethod === opt.key}
          onClick={() => setProveMethod(opt.key)}
        >
          <div>
            <b>{opt.label}</b>
            <span>{opt.sub}</span>
          </div>
        </button>
      ))}

      <PrimaryButton
        onClick={handleSubmit}
        disabled={submitting || !hostName.trim() || !hostEmail.trim()}
        className="pri-btn--mt"
      >
        {submitting ? 'Submitting…' : 'Finish sign-up'}
      </PrimaryButton>

      <p className="lmf-fine">
        Your listing shows as pending until we&apos;ve checked it&apos;s yours.
      </p>
    </>
  )
}

// ── Main flow ─────────────────────────────────────────────────────────────────

export function ListMicFlow() {
  const [step, setStep]       = useState<Step>(1)
  const [dMode, setDMode]     = useState<DetailsMode>('form')
  const [name, setName]       = useState('')
  const [venue, setVenue]     = useState('')
  const [category, setCategory] = useState<Category>('Comedy')
  const [schedule, setSchedule] = useState<ScheduleRule | null>(null)
  const [details, setDetails] = useState<ListingDetails>(defaultDetails())
  const [parsed, setParsed]   = useState<ParsedListing | null>(null)
  const [submitError, setSubmitError] = useState('')

  const stepLabel = step === 1 ? '1' : step === 2 ? '2' : step === 3 ? '3' : '3'
  const stepTotal = '3'

  function goBack() {
    if (step === 1) {
      if (window.history.length > 1) { window.history.back() } else { window.location.href = '/' }
      return
    }
    if (step === 2 && dMode === 'parsed') { setDMode('describe'); return }
    if (step === 2) { setStep(1); return }
    if (step === 3) { setStep(2); return }
  }

  async function handleSubmit(contact: {
    hostName: string; hostEmail: string; hostPhone: string
    checkInPref: 'email'|'text'|'both'; proveMethod: 'code'|'venue_email'
  }) {
    setSubmitError('')
    try {
      const res = await fetch('/api/list-mic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name, venue, category,
          schedule_rule: schedule,
          details,
          parsed: parsed ?? null,
          contact,
        }),
      })
      if (!res.ok) {
        const e = await res.json().catch(() => ({ error: 'Unknown error' })) as { error?: string }
        throw new Error(e.error ?? `HTTP ${res.status}`)
      }
      setStep('done')
    } catch (e: unknown) {
      setSubmitError(e instanceof Error ? e.message : 'Something went wrong. Try again.')
    }
  }

  if (step === 'done') {
    return (
      <div className="wrap">
        <DoneState
          title="Listing submitted"
          message="Your mic is pending while we verify it's yours. We'll be in touch soon."
        >
          <a href="/" className="pri-btn">Back to Stagebase</a>
        </DoneState>
      </div>
    )
  }

  return (
    <div className="lmf">
      <div className="lmf-top">
        <button type="button" className="ico-btn" aria-label="Back" onClick={goBack}>
          <IcoBack />
        </button>
        <span className="lmf-breadcrumb">
          List your mic · step {stepLabel} of {stepTotal}
        </span>
      </div>

      <div className="wrap">
        {step === 1 && (
          <>
            <div className="lmf-header">
              <h3 className="lmf-title" data-t="Basics">Basics</h3>
            </div>
            <Step1
              name={name} venue={venue} category={category} schedule={schedule}
              setName={setName} setVenue={setVenue}
              setCategory={setCategory} setSchedule={setSchedule}
              onNext={() => setStep(2)}
            />
          </>
        )}

        {step === 2 && (
          <>
            <div className="lmf-header">
              <h3 className="lmf-title" data-t="Details">Details</h3>
              <div className="lmf-tabs">
                <button
                  type="button"
                  className={`lmf-tab${dMode !== 'describe' && dMode !== 'parsed' ? ' lmf-tab--on' : ''}`}
                  onClick={() => setDMode('form')}
                >Fill in the form</button>
                <button
                  type="button"
                  className={`lmf-tab${dMode === 'describe' || dMode === 'parsed' ? ' lmf-tab--on' : ''}`}
                  onClick={() => { if (dMode !== 'parsed') setDMode('describe') }}
                >Just describe it</button>
              </div>
            </div>

            {(dMode === 'form') && (
              <DetailsForm
                category={category}
                details={details}
                onChange={setDetails}
                onNext={() => setStep(3)}
              />
            )}

            {dMode === 'describe' && (
              <DescribeIt
                category={category}
                basics={{
                  name, venue,
                  scheduleDescription: schedule ? describeSchedule(schedule) : '',
                }}
                details={details}
                onParsed={p => { setParsed(p); setDMode('parsed') }}
              />
            )}

            {dMode === 'parsed' && parsed && (
              <ParsedDetails
                parsed={parsed}
                category={category}
                onLooksRight={() => setStep(3)}
              />
            )}
          </>
        )}

        {step === 3 && (
          <>
            <div className="lmf-header">
              <h3 className="lmf-title" data-t="You">You</h3>
            </div>
            {submitError && <p className="lmf-error">{submitError}</p>}
            <Step3 onSubmit={handleSubmit} />
          </>
        )}
      </div>
    </div>
  )
}
