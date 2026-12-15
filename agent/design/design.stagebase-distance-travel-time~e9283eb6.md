<!-- @scry.entry
id: design.stagebase-distance-travel-time~e9283eb6
kind: design
status: active
weight: 0.8
tags:
  - "topic:stagebase"
  - "stagebase"
  - "topic:location"
  - "location"
  - "topic:distance"
  - "distance"
  - "topic:travel-time"
  - "travel-time"
  - "scope:feature"
  - "feature"
summary: >
  Design for user location + distance/travel-time on Stagebase event
  cards. User enters starting point (typed address/ZIP or browser
  geolocation); each card shows how far the venue is so visitors can
  plan which mics to attend. Covers location input UX (BottomSheet, 
  localStorage), venue coordinate backfill (Nominatim geocoding),
  routing service comparison (Haversine vs Google/Mapbox/ORS/OSRM),
  and card placement options (new dist row vs inline in where row).
  Recommendation: ship straight-line Haversine miles in Phase 1 (zero
  cost, zero key), add drive time via Mapbox Matrix API in Phase 2.
  Also: stagebase distance, travel time, event card distance, user
  location input, haversine miles, mapbox matrix, openrouteservice,
  google distance matrix, venue coordinates, geocoding Nominatim,
  localStorage location, near filter, closest sort.
rationale: >
  Originator directive 2026-12-15: "Let the user enter their location,
  and then we can see the distance in miles and travel time to various
  mics built into the event cards so that they can plan a little more."
  Without this design, the builder would have to make venue-coordinate,
  API-key, and card-layout decisions without review. Mocks let the
  originator pick a card treatment before code is written.
applies: >
  building the distance feature for stagebase event cards, adding a
  location input to the stagebase home page, choosing a routing service
  for stagebase, geocoding stagebase venues, adding distance sorting
seeded_questions:
  - "How does distance work on Stagebase event cards?"
  - "Where does the user set their location on Stagebase?"
  - "stagebase distance miles travel time design"
  - "How are Stagebase venue coordinates populated?"
  - "Which routing service should Stagebase use for drive time?"
  - "stagebase mapbox haversine routing API"
@scry.entry.end -->

# Design: User Location, Distance, and Travel Time on Event Cards

Originator directive, 2026-12-15 (verbatim):
> "Let the user enter their location, and then we can see the distance
> in miles and travel time to various mics built into the event cards
> so that they can plan a little more."

---

## 1. What we're building

A visitor sets their starting point. Each event card then shows how far
away the venue is in miles (and optionally how long it takes to drive
there), so they can quickly pick mics within reasonable travel range.
No sign-in required. The location is stored locally in the browser.

---

## 2. Location input

### Entry point

A compact **"Near:"** control sits in the filter bar, between the
search input and the category chips row. It is small and unobtrusive
so it does not compete with the search or chips.

- **Location not set:** `📍 Set location` in `--muted` text with a
  small map-pin SVG icon. Tapping opens the BottomSheet.
- **Location set:** `📍 Near: Tempe, AZ  ×` with the label in
  `--text` and the × in `--muted`. Tapping the × clears immediately.
  Tapping the label reopens the sheet to edit.

### Location input sheet

Uses the existing `BottomSheet` / `.fb-sheet` shell. Title:
"Your starting point".

Contents:

1. **Text input** (font-size 16px, iOS autozoom rule)
   Placeholder: "Address, intersection, or ZIP code"
   Submits on Enter or the "Set" button.

2. **"Use my current location"** primary button
   Uses `navigator.geolocation.getCurrentPosition()`.
   On success: reverse-geocodes to a city-level label (see §2.2 below).
   On denial or timeout: shows brief inline error — "Location access
   denied. Try entering an address." — and the input stays open.

3. **"Clear location"** text link, visible only when a location is
   already stored.

### Storage

localStorage key: `sb-user-location`
Schema: `{ label: string, lat: number, lng: number }`

- Never sent to the server in Phase 1 (Haversine computed browser-side).
- In Phase 2 (drive time), the Worker needs it; it goes in the request
  body, not a cookie or session — stateless, ephemeral.
- Cleared when user taps "×" on the chip, or via "Clear location" in
  the sheet.
- If the stored value fails to parse on read, clear and proceed as if
  unset.

### Reverse geocoding (browser geolocation path only)

When the user taps "Use my current location" and we receive raw lat/lng
from the browser, we need a human-readable label to show in the chip
(e.g. "Tempe, AZ" rather than "33.4255, −111.9400").

Option: call Nominatim (OpenStreetMap) reverse geocode endpoint:
`https://nominatim.openstreetmap.org/reverse?lat=X&lon=Y&format=json`
Returns a city/town/suburb label. Free, no key. Rate limit: 1 req/s —
fine since this only fires on explicit user action. If the call fails,
fall back to showing the ZIP or "Current location".

For typed addresses/ZIPs, the user's own text becomes the label
(no geocoding needed in Phase 1 — just parse their text as a search
query in Phase 2).

---

## 3. Venue coordinates

### Current state

**All seeded venues have `lat = NULL, lng = NULL`.** The schema
(`0001_initial_schema.sql`) is ready; the data is not. Addresses exist
for all 30+ seed venues (e.g. "29 W Southern Ave", "Tempe").

### Backfill plan

A one-time script geocodes all venues with a non-null `address` via
the Nominatim geocoding API:

```
GET https://nominatim.openstreetmap.org/search
    ?q={address}+{city}+AZ&format=json&limit=1
```

Nominatim usage policy: 1 request/second maximum, non-commercial use.
Acceptable for a one-time batch over ~50 venues at 1 req/s (~1 minute
total). Result: `UPDATE venues SET lat=?, lng=? WHERE id=?`.

For venues without an address, fall back to `{name}+{city}+AZ`.
Flag any results with low confidence score for manual review.

This script can run as a one-off admin script or be added to the
stagebase-validator/scout cron as a nightly coordinate-fill pass for
newly added venues.

### Ongoing

For new venues added by crawler or submission: geocode at import time
using the same Nominatim endpoint.

### Cards with no venue coordinates

The distance row is simply hidden. The card looks exactly as it does
today. Missing coordinates are not surfaced to the user.

---

## 4. Distance vs travel time

### Straight-line distance (Haversine)

Computed entirely in the browser from `[user lat, user lng]` and
`[venue lat, venue lng]` using the Haversine formula. No API key,
no server call, instant, zero cost.

Result: "2.3 mi" (or km with a toggle later). Labeled as straight-line
in the design; phrasing on the card is just the number + "mi" so
users understand it is an approximation.

**Recommendation: ship this in Phase 1.** It unblocks the feature
immediately with no external dependencies.

### Drive time (Phase 2)

Routing APIs compared at Stagebase's scale (~50 venues,
early-stage traffic, caching 1 matrix call per unique location):

```
Service              Key?            Free tier          Cost beyond
--------------------------------------------------------------------
Google Distance      Yes (GCP        40k elements/mo   $5 / 1000
Matrix               project +       ($200 credit)     elements
                     billing)

Mapbox Matrix API    Yes (free       100k calls/mo     $0.50 / 1000
                     Mapbox acct)                       calls

OpenRouteService     Yes (free       2k requests/day   Paid plans
(ORS)                acct,           (~60k/mo)
                     openrouteservice.org)

Public OSRM          No              Unlimited         —
(router.project-     (not for
osrm.org)            production)
```

**Recommendation: Mapbox Matrix API.**
- 100k free calls/month is far more than Stagebase will use. At 50
  venues and 2 location changes per active user per day, 100k covers
  ~1,000 unique active users per day — well beyond current scale.
- Simple sign-up. Token goes into the Worker as `MAPBOX_TOKEN` secret
  (via `wrangler secret put MAPBOX_TOKEN`) and never touches the client.
- One matrix call: 1 origin × all venues → returns drive times for
  all cards simultaneously.

**Caching (Phase 2):** When the user sets their location, the Worker
makes ONE Mapbox Matrix call. The response is cached in localStorage
keyed by a ~1 km geohash of the user's coordinates. Subsequent page
loads or card renders within that geohash hit the cache. This means
1 API call per location change, not 1 per card.

**Originator action needed for Phase 2:** Create a free Mapbox account
at mapbox.com, generate a public access token. Post it to
`https://prmichaelsen.reflecttech.ai/drop?name=stagebase-mapbox-token`.

---

## 5. Card placement

The event card's current DOM structure:

```
<article class="card">
  <div class="r1">     time + category badge
  <h3>                 event name
  <div class="where">  pin icon + venue name + city
  [NEW ELEMENT HERE]
  <div class="r3">     tags + status badge
  <div class="acts">   Add to calendar + Remind me
  <div class="src-line"> source + details link
</article>
```

Two options mocked:

**Option A — Distance row (`.dist`):**
A new compact row immediately below `.where`, shown only when the user
has a location set and the venue has coordinates.

```
  🚗  2.3 mi  ·  ~8 min
```

- Left-aligned, `--muted` color, 13px, font-weight 600.
- Car SVG icon (17×17). Dot separator. Tilde prefix on drive time
  signals estimation.
- When only straight-line is available (Phase 1): `↗ ~2.3 mi` with
  an arrow icon instead of the car.
- Zero vertical space added when not shown.

**Option B — Inline in where row:**
The distance is appended to the `.where` line, after the city badge.

```
  📍  Yucca Tap Room  TEMPE  ·  2.3 mi
```

- Saves vertical space. Slightly busier; works better on desktop where
  cards are wider.

Decision: the mocks show both; originator picks.

---

## 6. No location set state

When no location is stored:

- Cards look exactly as today (no distance row, no empty row).
- Filter bar shows "Set location" in `--muted` text.
- The feature is discoverable but not intrusive.

---

## 7. Sorting by distance (optional)

**Recommendation:** Add a "Closest" sort option in the category chips
row, only when location is set. Distance-based *filtering* (hide cards
beyond N miles) is too aggressive for open mic browsing — a mic at
15 miles may still be the best option on a given night. Sorting by
closest is the gentler default.

This is optional scope for the same build ticket, or a follow-on.
The mocks include a "Closest" chip to show how it looks; it is not a
required deliverable of this design unit.

---

## 8. Summary of originator decisions needed

| Decision | Options |
|----------|---------|
| Card treatment | Option A (distance row) or Option B (inline where) |
| Drive time (Phase 2) | Mapbox recommended — originator needs to create free account + post token to /drop |
| Venue coordinate backfill | Run one-time Nominatim script now, or defer until Phase 2 |
| Distance sorting | Include "Closest" sort chip in same build, or defer |
