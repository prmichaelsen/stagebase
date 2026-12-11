/**
 * DetailsForm — step-2 "Fill in the form" for listing a mic (screens 7b/7c).
 *
 * Reused by Host Build D on the host page (edit listing).
 * Comedy and Music show different fields per the mocks.
 * Cost, Set length, and misc options are shared across kinds.
 *
 * Rules:
 *   - Inputs >= 16px (iOS autozoom)
 *   - No emoji icons; use Lucide or hand-rolled SVG
 *   - Light and dark both match the mocks
 */

import { useState } from 'react'
import { Field } from './Field'
import { Stepper } from './Stepper'
import { ToggleRow } from './ToggleRow'
import { PrimaryButton } from './PrimaryButton'
import { DoBetterModal } from './DoBetterModal'
import type { ListingDetails } from './ListMicFlow'

type CostKind = 'Free' | 'Cover' | 'Buy something'
const COST_OPTIONS: CostKind[] = ['Free', 'Cover', 'Buy something']

function IcoHelp() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" width="20" height="20">
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <path d="M12 17h.01" />
    </svg>
  )
}

interface Props {
  category: string
  details: ListingDetails
  onChange: (d: ListingDetails) => void
  onNext: () => void
}

export function DetailsForm({ category, details, onChange, onNext }: Props) {
  const [showDoBetter, setShowDoBetter] = useState(false)
  const isComedy = category === 'Comedy'
  const isMusic  = category === 'Music'

  function update(patch: Partial<ListingDetails>) {
    onChange({ ...details, ...patch })
  }

  const costKind: CostKind =
    details.costKind === 'cover' ? 'Cover' :
    details.costKind === 'purchase' ? 'Buy something' : 'Free'

  function setCostKind(label: CostKind) {
    update({
      costKind: label === 'Cover' ? 'cover' : label === 'Buy something' ? 'purchase' : 'free',
      coverAmount: label === 'Cover' ? (details.coverAmount ?? 0) : undefined,
      purchaseText: label === 'Buy something' ? (details.purchaseText ?? '') : undefined,
    })
  }

  const descPlaceholder = isComedy
    ? 'e.g. Light at 1 minute. Host closes.'
    : isMusic
    ? 'e.g. House piano. Two mics, one DI.'
    : 'e.g. All genres welcome. 10-minute sets.'

  return (
    <div className="details-form">
      <Field label="Description" hint="what it's like, who it's for">
        <textarea
          value={details.description}
          onChange={e => update({ description: e.target.value })}
          placeholder={descPlaceholder}
          style={{ fontSize: '16px' }}
        />
      </Field>

      <Field label="Cost">
        <div className="fb-chips">
          {COST_OPTIONS.map(opt => (
            <button
              key={opt}
              type="button"
              className={`fb-chip${costKind === opt ? ' on' : ''}`}
              aria-pressed={costKind === opt}
              onClick={() => setCostKind(opt)}
            >{opt}</button>
          ))}
        </div>
        {costKind === 'Cover' && (
          <input
            type="number"
            inputMode="decimal"
            value={details.coverAmount ?? ''}
            onChange={e => update({ coverAmount: parseFloat(e.target.value) || 0 })}
            placeholder="Cover amount"
            style={{ fontSize: '16px', marginTop: '8px' }}
          />
        )}
        {costKind === 'Buy something' && (
          <input
            type="text"
            value={details.purchaseText ?? ''}
            onChange={e => update({ purchaseText: e.target.value })}
            placeholder="e.g. one drink minimum"
            style={{ fontSize: '16px', marginTop: '8px' }}
          />
        )}
      </Field>

      <Field label="Set length">
        {isMusic ? (
          <>
            <p className="set-hint">fill in one or both</p>
            <div className="set-row">
              <input
                type="number"
                inputMode="numeric"
                value={details.setSongs ?? ''}
                onChange={e => update({ setSongs: parseInt(e.target.value, 10) || undefined })}
                placeholder="songs"
                style={{ fontSize: '16px', flex: 1 }}
              />
              <span className="set-unit">songs</span>
              <span className="set-or">or</span>
              <input
                type="number"
                inputMode="numeric"
                value={details.setMinutes ?? ''}
                onChange={e => update({ setMinutes: parseInt(e.target.value, 10) || undefined })}
                placeholder="min"
                style={{ fontSize: '16px', flex: 1 }}
              />
              <span className="set-unit">min</span>
            </div>
            <p className="set-hint-sub">Leave either box empty. If you fill in both, it&apos;s whichever comes first.</p>
          </>
        ) : (
          <div className="set-row">
            <input
              type="number"
              inputMode="numeric"
              value={details.setMinutes ?? ''}
              onChange={e => update({ setMinutes: parseInt(e.target.value, 10) || undefined })}
              placeholder="minutes"
              style={{ fontSize: '16px', flex: 1 }}
            />
            <span className="set-unit">minutes</span>
          </div>
        )}
      </Field>

      {isComedy && (
        <div className="tog-list comedy-opts">
          <div className="comedy-opt-row">
            <ToggleRow
              label="Bringer"
              sub="Comics bring people to get a spot"
              checked={details.bringer}
              onChange={v => update({ bringer: v })}
            />
            {details.bringer && (
              <div className="bringer-count">
                <span>People each comic brings</span>
                <Stepper
                  value={details.bringerCount ?? 2}
                  min={1}
                  max={10}
                  size="sm"
                  onChange={v => update({ bringerCount: v })}
                />
              </div>
            )}
          </div>
          <ToggleRow
            label="Bucket mic"
            sub="Names drawn at random, not first come"
            checked={details.bucket}
            onChange={v => update({ bucket: v })}
          />
          <ToggleRow
            label="Clean mic"
            sub="No profanity or explicit material"
            checked={details.clean}
            onChange={v => update({ clean: v })}
          />
          <div className="do-better-row">
            <ToggleRow
              label="Do Better"
              sub="Follows the Do Better Comedy guidelines"
              checked={details.doBetter}
              onChange={v => update({ doBetter: v })}
            />
            <button
              type="button"
              className="qb"
              aria-label="What is Do Better?"
              onClick={() => setShowDoBetter(true)}
            >
              <IcoHelp />
            </button>
          </div>
        </div>
      )}

      <Field label="Anything else" hint="optional">
        <textarea
          value={details.notes}
          onChange={e => update({ notes: e.target.value })}
          placeholder=""
          style={{ fontSize: '16px' }}
        />
      </Field>

      <PrimaryButton onClick={onNext}>Next</PrimaryButton>

      {showDoBetter && <DoBetterModal onClose={() => setShowDoBetter(false)} />}
    </div>
  )
}
