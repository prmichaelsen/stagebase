<!-- @scry.entry
id: design.stagebase-weblab~a1b2c3d4
kind: design
status: active
weight: 0.9
tags:
  - "topic:weblab"
  - "weblab"
  - "topic:feature-flags"
  - "feature-flags"
  - "topic:experiments"
  - "experiments"
  - "scope:stagebase"
  - "stagebase"
summary: >
  How-to guide for creating, ramping, and testing feature flags in
  Stagebase (stagebase.app) using the weblab v2 system. Covers the
  admin CLI, anonymous visitor bucketing via sb_vid cookie, the ?wl=
  URL parameter for developer device testing, and the rollout state
  machine. Also: weblab stagebase, feature flag stagebase, experiment
  stagebase, sb_vid cookie, ?wl= override, wl param, url override,
  ramp, treatment, D1, scripts/weblab.ts, stagebase-worker weblab.
rationale: >
  Stagebase-specific how-to so future wakes can use and understand the
  weblab system without reading all of weblab v2 from scratch.
applies: >
  creating a feature flag in Stagebase, ramping an experiment,
  testing a flag on a specific device, administering stagebase weblab
seeded_questions:
  - "How do I create a feature flag in Stagebase?"
  - "How do I test a feature flag on my phone without login?"
  - "What is the sb_vid cookie?"
  - "How do I ramp a weblab experiment in Stagebase?"
  - "stagebase weblab ?wl= override"
  - "how to test stagebase feature flag on device"
@scry.entry.end -->

# Weblab v2 — Stagebase how-to

Feature flags and experiments for stagebase.app. The system is anonymous-
visitor-first: every user is identified by the `sb_vid` cookie (a UUID set
by the worker). No login is required for bucketing.

## Concepts

**Feature key** — a unique string slug like `stagebase-distance-filter`.
Used as the primary identifier everywhere.

**Treatment** — a string value: `control`, `T1`, `T2`, etc.  What a user
sees depends on which treatment they receive.

**Ramp** — the fraction of visitors who get a non-default treatment,
in basis points (0–10000; 10000 = 100%). Only enrolled visitors get a
treatment; the rest fall through to the default.

**sb_vid** — an `HttpOnly` UUID cookie set on first visit (1-year TTL).
This is the entity ID for bucketing. Visitors get the same treatment on
every visit until the ramp or grant changes.

**URL override (`?wl=`)** — append `?wl=flag:T1` to any stagebase.app
URL to test a flag on that device. The override persists in the `sb_wl`
cookie until you use `?wl=clear`. No login or secret required; use only
for unreleased features that are not security-sensitive.

**Rollout state machine**: `off → experiment → experiment_hold →
launch → full`. The 15-min cron advances the state automatically
when monitors are green (MVP: always green).

## Admin CLI

The admin CLI lives at `scripts/weblab.ts`. Run it via:

```
npx tsx scripts/weblab.ts <command>
```

You need `CLOUDFLARE_API_TOKEN` and optionally `CLOUDFLARE_ACCOUNT_ID`
in the environment (or `agent/secrets/cloudflare.*` files).

### Create a flag

```
npx tsx scripts/weblab.ts create stagebase-my-flag \
  --description "My new feature" \
  --default-treatment control
```

Creates the flag in `off` state with ramp_bp = 0.

### Add treatments

```
npx tsx scripts/weblab.ts grant add <key> <entity-type> <entity-id> <treatment>
```

Or set a ramp and start the rollout (see below).

### Check flag status

```
npx tsx scripts/weblab.ts status stagebase-my-flag
```

Shows current rollout_state, ramp_bp, next scheduled step.

### Kill a flag immediately

```
npx tsx scripts/weblab.ts kill stagebase-my-flag
```

Sets `kill_switch = 1`. All visitors get `null` treatment (and your
React code should fall back to the default/closed behavior).

### Revive a killed flag

```
npx tsx scripts/weblab.ts revive stagebase-my-flag
```

### Test a flag on your device (?wl= URL override)

Navigate to any page with the `?wl=` parameter to pin your device to a
specific treatment — no secret or login needed:

```
# Enable stagebase-distance on your phone
https://stagebase.app/?wl=stagebase-distance:T1

# Enable two flags at once
https://stagebase.app/?wl=stagebase-distance:T1,stagebase-by-venue:T1

# Remove the stagebase-distance override (back to ramp)
https://stagebase.app/?wl=stagebase-distance:C

# Clear all overrides
https://stagebase.app/?wl=clear
```

The override is stored in the `sb_wl` cookie (not HttpOnly) and
persists across page reloads and browser restarts until cleared.
The `?wl=` parameter is stripped from the address bar after applying.

**Security note:** any visitor who learns a flag name can use `?wl=`
to enable it. Never gate security-sensitive behavior on a weblab flag.

### Rollout: start an experiment

```
npx tsx scripts/weblab.ts rollout start stagebase-my-flag
```

Starts the 5-step ramp: 1% → 5% → 10% → 25% → 50%, one step every
24 hours (auto-advanced by cron).

### Rollout: launch to 100%

```
npx tsx scripts/weblab.ts rollout launch stagebase-my-flag
```

After a successful experiment, begins the 5-step launch ramp:
50% → 62.5% → 75% → 87.5% → 100%, one step every 48 hours.

### Rollout: pause / resume

```
npx tsx scripts/weblab.ts rollout pause stagebase-my-flag
npx tsx scripts/weblab.ts rollout resume stagebase-my-flag
```

### Rollout: reset to off

```
npx tsx scripts/weblab.ts rollout reset stagebase-my-flag
```

### Ramp: set directly

```
npx tsx scripts/weblab.ts ramp set stagebase-my-flag 5000
```

5000 bp = 50% of visitors enrolled.

## Using flags in code

### Server-side (Worker)

In a loader or API handler, import from `../weblab`:

```typescript
import { evaluateFeature, writeExposure } from '../weblab'

const result = await evaluateFeature(env.DB, 'stagebase-my-flag', {
  userId: visitorId,       // the sb_vid cookie value
  businessId: null,        // always null for Stagebase (no login)
})
// Log the exposure (non-blocking)
ctx.waitUntil(
  writeExposure(env.DB, result, {
    featureKey: 'stagebase-my-flag',
    entityType: 'user',
    entityId: visitorId,
  }),
)
// Use the treatment
const showNewFilter = result.treatment === 'T1'
```

The visitor ID comes from the `sb_vid` cookie. The API route
`/api/weblab/features` reads and sets the cookie automatically; use
that route for client-side access.

### Client-side (React)

Import the hook from `../useWeblab`:

```typescript
import { useWeblab } from '../useWeblab'

function MyComponent() {
  const { treatment, loading } = useWeblab('stagebase-my-flag')
  if (loading) return null
  if (treatment === 'T1') return <NewFeature />
  return <CurrentFeature />
}
```

The hook fetches `/api/weblab/features` on first render, caches in
`localStorage` for 5 minutes, and returns the treatment synchronously
on subsequent renders.

For pages with SSR, prefer the server-side evaluation path and pass the
treatment as a prop — this avoids a client round-trip and prevents
flicker.

## Adding a flag to `FEATURE_KEYS_FOR_CLIENT`

The client bundle only sends treatments for keys listed in
`FEATURE_KEYS_FOR_CLIENT` in `src/weblab.ts`. Add your key there:

```typescript
export const FEATURE_KEYS_FOR_CLIENT = [
  'stagebase-my-flag',
] as const
```

Flags not in this list are only accessible via server-side evaluation.

## Verification checklist (new flag)

1. Create the flag with `scripts/weblab.ts create`.
2. Visit `https://stagebase.app/?wl=stagebase-my-flag:T1` on your phone.
3. Confirm the page shows the `T1` treatment immediately (no reload).
4. Open an incognito/private window (no `sb_wl` cookie) — confirm it
   gets `control` (or whatever the default is at the current ramp).
5. Test `?wl=stagebase-my-flag:C` removes the override.
6. When done: `npx tsx scripts/weblab.ts kill stagebase-my-flag` and
   then delete if throwaway.

## Migrations

The weblab tables are created by D1 migrations in `migrations/`:

```
0019_weblab_features.sql
0020_weblab_treatments.sql
0021_weblab_email_overrides.sql
0022_weblab_entity_grants.sql
0023_weblab_monitors.sql
0024_weblab_exposures.sql
0025_weblab_audit.sql
```

Migrations run automatically on `wrangler deploy`. No manual step needed.
