/**
 * ChipGrid — multi-select grid of toggle chips.
 *
 * Used for day-of-week pickers, week-of-month pickers, etc.
 * Each item is a pressable chip; multiple can be selected.
 *
 * Rules:
 *   - cols controls grid columns (3, 4, 5, 7); default 7
 *   - items: array of { value, label }
 *   - selected: Set<string> of selected values
 *   - onToggle receives the toggled value
 */

interface Item {
  value: string
  label: string
}

interface Props {
  items: Item[]
  selected: Set<string>
  onToggle: (value: string) => void
  cols?: 3 | 4 | 5 | 7
}

export function ChipGrid({ items, selected, onToggle, cols = 7 }: Props) {
  const gridCls = [
    'chip-grid',
    cols === 5 ? 'chip-grid--5' : '',
    cols === 4 ? 'chip-grid--4' : '',
    cols === 3 ? 'chip-grid--3' : '',
  ].filter(Boolean).join(' ')

  return (
    <div className={gridCls} role="group">
      {items.map(item => (
        <button
          key={item.value}
          type="button"
          className="chip-grid__item"
          aria-pressed={selected.has(item.value) ? 'true' : 'false'}
          onClick={() => onToggle(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}

/** Day-of-week preset (Sun–Sat, single-letter labels). */
export const DAYS_OF_WEEK: { value: string; label: string }[] = [
  { value: 'sun', label: 'S' },
  { value: 'mon', label: 'M' },
  { value: 'tue', label: 'T' },
  { value: 'wed', label: 'W' },
  { value: 'thu', label: 'T' },
  { value: 'fri', label: 'F' },
  { value: 'sat', label: 'S' },
]

/** Week-of-month preset (1st–Last, 5 columns). */
export const WEEKS_OF_MONTH: { value: string; label: string }[] = [
  { value: '1', label: '1st' },
  { value: '2', label: '2nd' },
  { value: '3', label: '3rd' },
  { value: '4', label: '4th' },
  { value: 'last', label: 'Last' },
]
