/**
 * Ask Stagebase ref chips + in-text mic links (regression, 2026-12-16).
 *
 * Bug: replies showed no chips and no linked mic names when the model
 * named a mic by venue, named a series with no upcoming event, or left
 * refs out. These tests pin the server resolver, the rendered chip and
 * link, and a conversation restored from localStorage.
 */
import { describe, it, expect, beforeEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { LinkedReplyText } from './LinkedReplyText'
import { RefChipList } from './RefChip'
import { resolveChatRefs, type ChatRef } from '../utils/chat-refs'
import { saveMessages, loadMessages, type Msg } from '../lib/chat-store'

const events = [
  { id: 'ev_fatso_1217', series_id: 's_fatso_th', name: "Fatso's Pizza Open Mic", date: '2026-12-17', venue_name: "Fatso's Pizza" },
  { id: 'ev_fatso_1224', series_id: 's_fatso_th', name: "Fatso's Pizza Open Mic", date: '2026-12-24', venue_name: "Fatso's Pizza" },
  { id: 'ev_woodshed',   series_id: 's_woodshed_we', name: 'Woodshed Open Mic', date: '2026-12-16', venue_name: 'Woodshed' },
  { id: 'ev_santan',     series_id: 's_santan_tu', name: 'SanTan Brewing Open Mic Night', date: '2026-12-15', venue_name: 'SanTan Brewing' },
]
const series = [
  { id: 's_fatso_th',    name: "Fatso's Pizza Open Mic", venue_name: "Fatso's Pizza" },
  { id: 's_woodshed_we', name: 'Woodshed Open Mic', venue_name: 'Woodshed' },
  { id: 's_santan_tu',   name: 'SanTan Brewing Open Mic Night', venue_name: 'SanTan Brewing' },
  { id: 's_poetry_fri',  name: 'First Friday Poetry Open Reading', venue_name: 'Changing Hands Bookstore' },
]

describe('resolveChatRefs', () => {
  it('maps event refs to one series ref each, with venue', () => {
    const refs = resolveChatRefs(
      "Fatso's Pizza hosts a music open mic on Thursdays.",
      [{ id: 'ev_fatso_1217', name: "Fatso's Pizza Open Mic" }, { id: 'ev_fatso_1224', name: "Fatso's Pizza Open Mic" }],
      events, series,
    )
    expect(refs).toEqual([{ id: 's_fatso_th', name: "Fatso's Pizza Open Mic", date: '2026-12-17', venue: "Fatso's Pizza" }])
  })

  it('accepts a series id for a series with no upcoming event', () => {
    const refs = resolveChatRefs('The First Friday Poetry Open Reading runs monthly.',
      [{ id: 's_poetry_fri', name: 'First Friday Poetry Open Reading' }], events, series)
    expect(refs.map(r => r.id)).toEqual(['s_poetry_fri'])
  })

  it('recovers refs the model left out, in reply order', () => {
    const refs = resolveChatRefs(
      'Tonight: SanTan Brewing at 5 PM, then Woodshed at 8 PM.',
      [{ id: 'ev_woodshed', name: 'Woodshed Open Mic' }], events, series)
    expect(refs.map(r => r.id)).toEqual(['s_santan_tu', 's_woodshed_we'])
  })

  it('never invents a ref for an unknown id', () => {
    expect(resolveChatRefs('Nothing matches.', [{ id: 'made_up', name: 'Fake Mic' }], events, series)).toEqual([])
  })
})

const reply: Msg = {
  role: 'assistant',
  text: "Fatso’s Pizza hosts a music open mic on Thursdays at 6 PM.",
  refs: [{ id: 's_fatso_th', name: "Fatso's Pizza Open Mic", date: '2026-12-17', venue: "Fatso's Pizza" }],
}

function renderAssistant(m: Msg): string {
  return renderToStaticMarkup(
    <div>
      <p className="chat-m asst"><LinkedReplyText text={m.text} refs={m.refs} /></p>
      <RefChipList refs={m.refs} />
    </div>,
  )
}

function expectChipAndLink(html: string) {
  expect(html).toContain('<a href="/-/e/s_fatso_th" class="chat-chip">Fatso&#x27;s Pizza Open Mic')
  expect(html).toMatch(/<a href="\/-\/e\/s_fatso_th" class="chat-ref">Fatso’s Pizza<\/a> hosts/)
}

describe('assistant message with refs', () => {
  it('renders a chip and links the venue-only mention', () => {
    expectChipAndLink(renderAssistant(reply))
  })

  it('links the full mic name', () => {
    const refs: ChatRef[] = [{ id: 's_woodshed_we', name: 'Woodshed Open Mic', venue: 'Woodshed' }]
    const html = renderToStaticMarkup(<LinkedReplyText text="Try Woodshed Open Mic on Wednesday." refs={refs} />)
    expect(html).toBe('Try <a href="/-/e/s_woodshed_we" class="chat-ref">Woodshed Open Mic</a> on Wednesday.')
  })

  it('does not link a venue shared by two refs', () => {
    const refs: ChatRef[] = [
      { id: 'a', name: 'Comedy Night', venue: 'Tempe Tavern' },
      { id: 'b', name: 'Music Night', venue: 'Tempe Tavern' },
    ]
    expect(renderToStaticMarkup(<LinkedReplyText text="Tempe Tavern has two." refs={refs} />)).toBe('Tempe Tavern has two.')
  })
})

describe('restored conversation', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    ;(globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v) },
      removeItem: (k: string) => { store.delete(k) },
    }
  })

  it('keeps refs (with venue) through save and reload', () => {
    saveMessages([{ role: 'user', text: 'Music on Thursdays?' }, reply])
    const restored = loadMessages()
    expect(restored[1].refs).toEqual(reply.refs)
    expectChipAndLink(renderAssistant(restored[1]))
  })
})
