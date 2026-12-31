# Stagebase

Phoenix metro open mic and jam listing site — [stagebase.app](https://stagebase.app)

**Stack:** TanStack Start + React + Tailwind | Cloudflare Workers + D1 + KV

**Design doc:** reflection: `agent/design/design.valley-open-mic-list~3ec5f174.md`

## Resources

| Resource        | ID / Name                            |
|-----------------|--------------------------------------|
| Worker          | `stagebase`                          |
| D1 database     | `stagebase-db` (f3f22538-7365-43ee)  |
| KV namespace    | `40596d015e0545e78c8ffe0d6cf6f3f7`   |
| CF zone         | `615798a6294e8c05582e7f6225e36c26`   |

## Development

```bash
pnpm install
pnpm dev
```

## Deploy

```bash
export CLOUDFLARE_API_TOKEN=...
export CLOUDFLARE_ACCOUNT_ID=<your-account-id>
pnpm deploy
```

## Code structure

```
src/
  components/      one component per file (PascalCase.tsx)
  components/icons.tsx   every SVG icon, exported by name — never inline
  lib/             pure helpers (labels, dates/times, sources, search, chat)
  routes/          thin: loader, head/meta, component composition only
  utils/           server functions, DB layer, types, Cloudflare bindings
  styles.css       global CSS; base classes with context modifiers
```

Rules:
- **Route files compose, they don't define.** No icons, label maps, helpers
  or sub-components defined inside a route file.
- **One definition per thing.** Every label, icon, formatter and UI piece
  exists exactly once. Search before writing; extract on second use.
- **Reasonable file sizes.** Under ~250 lines. Over 300 needs a reason.
- **Shared CSS bases.** A component's styles use a base class (`.cat`),
  with context modifiers for colour only (`.card .cat`, `.det-hero .cat`).
- **iOS 16px input rule.** Every `<input>`, `<textarea>`, `<select>` must
  be `font-size: 16px` or larger. Enforced by `tests/check-input-font-size.py`.

## License

Stagebase is open source under the
[GNU Affero General Public License v3.0 or later](LICENSE) (AGPL-3.0-or-later).

You are free to use, study, modify and distribute this software under those
terms. Network use counts as distribution — if you run a modified version
as a service, you must make the modified source available to users.

The copyright holder (Patrick Michaelsen) reserves the right to release
future versions under different terms, including proprietary ones.

## Data scripts

`scripts/listings.mjs` — write path for stagebase-scout and stagebase-validator.
Neither track may run raw SQL; all data writes go through this script.

```bash
# List all series with status and last check evidence
node scripts/listings.mjs list
node scripts/listings.mjs list --status unverified
node scripts/listings.mjs list --due-within-days 7

# Propose a new pending series from a JSON file
node scripts/listings.mjs propose candidate.json
# or shorthand:
node scripts/listings.mjs candidate.json

# Record a validation verdict (stagebase-validator)
node scripts/listings.mjs record-check \
  --id s_foo \
  --status likely \
  --source-url https://venue.example/events \
  --source-text "open mic every Tuesday 7–10pm" \
  --checked-at 2026-12-11T16:00:00Z

# Aliases used by stagebase-validator
node scripts/listings.mjs series list
node scripts/listings.mjs series update --id s_foo --status cancelled \
  --source-url https://venue.example --source-text "venue closed"

# Correct a series' public description (no status check needed)
node scripts/listings.mjs series update --id s_foo --description "Sunday open mic at ..."

# Replace the date list of a one-off listing (give every date to keep)
node scripts/listings.mjs series update --id s_foo --dates 2027-01-10,2027-01-17

# Set a venue's street address (geocoded; `list` shows venue_id)
node scripts/listings.mjs venue update --id v_foo --address "1 Example St, Mesa, AZ 85201"

# Use --local to test against local D1
node scripts/listings.mjs list --local
```

**Input format for `propose`** (`candidate.json`):

```json
{
  "venue": {
    "name": "SanTan Brewing",
    "address": "495 E Warner Rd, Chandler, AZ 85225",
    "city": "Chandler",
    "website": "https://santanbrewing.com"
  },
  "series": {
    "name": "SanTan Brewing Open Mic Night",
    "category": "music_mic",
    "tags": "[\"free\"]",
    "rrule": "FREQ=WEEKLY;BYDAY=TU",
    "start_time": "17:00",
    "duration_min": 180,
    "source_url": "https://santanbrewing.com/chandler/events",
    "source_text": "Open mic every Tuesday 5–8 pm"
  }
}
```

If a series with the same venue + day + start time (within 30 min) already exists,
`propose` returns `{ "duplicate": true, "existing_id": "...", "existing_name": "..." }`
and does not write. The validator sets status via `record-check`.

## Migrations

```bash
# Apply pending migrations to remote D1
wrangler d1 migrations apply stagebase-db --remote
```


