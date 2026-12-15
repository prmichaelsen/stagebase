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
  - "topic:mapbox"
  - "mapbox"
  - "scope:feature"
  - "feature"
summary: >
  Design for user location + distance/travel-time on Stagebase event
  cards. Routing service: Mapbox Matrix API (originator, 2026-12-15).
  User enters starting point (typed address/ZIP or browser geolocation);
  each card shows miles and drive time so visitors can plan which mics
  to attend. Covers location input UX (BottomSheet, localStorage), venue
  coordinate backfill plan, Mapbox Matrix batching (1 origin + up to 24
  venues per request), browser-side call with public restricted token,
  attribution requirements (Mapbox logo + OSM near data, no map
  required), and two card placement options (dist row vs inline where).
  Also: stagebase distance, travel time, event card distance, user
  location input, mapbox matrix API, mapbox attribution, geocoding
  Nominatim, localStorage location, near filter, closest sort,
  mapbox-stagebase.access_token, public access token restricted.
rationale: >
  Originator directive 2026-12-15: "Let the user enter their location,
  and then we can see the distance in miles and travel time to various
  mics built into the event cards so that they can plan a little more."
  Routing service decided 2026-12-15: Mapbox. Without this design, the
  builder would have to make venue-coordinate, API-key, card-layout,
  batching, and attribution decisions without review. Mocks let the
  originator pick a card treatment before code is written.
applies: >
  building the distance feature for stagebase event cards, adding a
  location input to the stagebase home page, using Mapbox Matrix for
  stagebase, geocoding stagebase venues, adding distance sorting
seeded_questions:
  - "How does distance work on Stagebase event cards?"
  - "Where does the user set their location on Stagebase?"
  - "stagebase distance miles travel time design"
  - "How are Stagebase venue coordinates populated?"
  - "Which routing service does Stagebase use for drive time?"
  - "stagebase mapbox matrix API attribution"
  - "mapbox-stagebase.access_token drop name"
  - "How does Mapbox Matrix batching work for stagebase?"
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
Requires an identifying `User-Agent` header — use `stagebase-geocode/1.0`.
Never use the originator's name or email in the User-Agent.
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

## 4. Distance and travel time — Mapbox Matrix API

**Routing service: Mapbox Matrix API** (originator, 2026-12-15:
"we'll go with Mapbox for now"). See research doc
`research.travel-time-routing-api-comparison~cfbd73a0` for the
full provider comparison. This section designs around the
decided service.

### What Mapbox Matrix returns

One API call, with 1 origin (the user's location) and N
destination coordinates (the venues), returns duration and distance
for each origin-destination pair. At Stagebase today (~23 venues)
that is 23 durations in one round trip.

The card shows: **"2.3 mi · ~8 min"** (Haversine miles for straight-line
distance; Mapbox duration for drive time). The tilde prefix on minutes
signals it is an estimate.

### Request structure

Endpoint:
```
GET https://api.mapbox.com/directions-matrix/v1/mapbox/driving/
    {lng1},{lat1};{lng2},{lat2};...
    ?annotations=duration,distance
    &sources=0
    &access_token={token}
```

- Coordinates are semicolon-separated, `lng,lat` order.
- `sources=0` means only the first coordinate is an origin.
- Remaining coordinates are all destinations.

### Batching when >24 venues

Mapbox Matrix allows at most **25 coordinates per request**
(1 origin + 24 destinations). With 23 venues today, one request covers
everything. As venues grow past 24, batch into chunks:

```
chunk_size = 24
for i in range(0, len(venues), chunk_size):
    batch = venues[i:i + chunk_size]
    call Matrix(origin, batch)
merge results
```

One extra call per 24 venues added. At current scale this never
matters; at 48 venues it becomes 2 calls per location change.

### Caching

When the user sets their location, one Matrix call fires. The response
is cached in localStorage:

```
key: "sb-ttimes:{lat3}:{lng3}"   # rounded to 3 decimals (~100 m)
val: { venue_id → { duration_s, distance_m }, fetched_at }
TTL: 24 hours
```

Subsequent page loads within ~100 m of the stored location reuse the
cache. This means **1 API call per location change**, not 1 per card
render.

### Free tier

Mapbox's free tier is **100,000 matrix elements per month**. One
element = one origin-destination pair. A single call with 1 origin
and 23 destinations consumes 23 elements. At 1 call per unique
location, Stagebase would need ~4,350 distinct daily visitors to
exhaust the free tier. That is not a near-term concern.

### Where the call runs: browser with a public restricted token

The Matrix call runs in the **browser**, using a Mapbox **public access
token** restricted to `stagebase.app` as the HTTP referer. No Worker
proxy is needed for MVP.

Restriction keeps the token safe: anyone who extracts it from the
browser can only use it from `stagebase.app` — it cannot be used
from an arbitrary origin.

**Token the originator needs to create:**
1. Log in to mapbox.com.
2. Create a new public access token.
3. Under "URL restrictions", add `https://stagebase.app/*`.
4. Upload it via the dashboard to `mapbox-stagebase.access_token`
   at `https://prmichaelsen.reflecttech.ai/drop?name=mapbox-stagebase.access_token`.

The Worker reads `agent/secrets/mapbox-stagebase.access_token` and
injects it into the page as a window global (or env var in the SSR
response), so the token never appears in source code.

### Cards with no venue coordinates

The distance row is hidden. The card looks exactly as it does today.
Missing coordinates are not surfaced to the user (see §3 for the
backfill plan).

---

## 5. Mapbox terms and attribution

**Can Stagebase show Matrix results without rendering a Mapbox map?**
Yes. Checked 2026-12-15 against Mapbox's attribution guidelines.

**Attribution is required**, even without a map on screen. Mapbox's
attribution guidelines say: "you are responsible for providing the
correct attribution for the Mapbox services that you use" and it
"must be displayed prominently next to the Mapbox service you are
using." The Directions API example in the docs shows attribution at
the end of a step-by-step list — same pattern applies to Matrix
results on cards.

**What attribution looks like:** Mapbox logo (SVG, downloadable from
mapbox.com/brand) + a link to `https://www.openstreetmap.org/about`.
Example placement:

```
[Cards showing distance/time]
Directions powered by [Mapbox logo]  ·  © OpenStreetMap
```

One attribution block per page, not one per card. Place it once at
the bottom of the event grid, visible only when any distance/time
data is showing (location is set and at least one venue has coords).

**Stagebase's cards comply** as long as attribution is present on
the page when Matrix results are displayed. No Mapbox map needs to
be rendered.

---

## 6. Card placement

The event card's current DOM structure (unchanged):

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

## 7. No location set state

When no location is stored:

- Cards look exactly as today (no distance row, no empty row).
- Filter bar shows "Set location" in `--muted` text.
- The feature is discoverable but not intrusive.

---

## 8. Sorting by distance (optional)

**Recommendation:** Add a "Closest" sort option in the category chips
row, only when location is set. Distance-based *filtering* (hide cards
beyond N miles) is too aggressive for open mic browsing — a mic at
15 miles may still be the best option on a given night. Sorting by
closest is the gentler default.

This is optional scope for the same build ticket, or a follow-on.
The mocks include a "Closest" chip to show how it looks; it is not a
required deliverable of this design unit.

---

## 9. Summary of originator decisions needed

| Decision | Options |
|----------|---------|
| Card treatment | Option A (distance row) or Option B (inline where) |
| Mapbox token | Originator creates token at mapbox.com, restricts to `stagebase.app`, posts to `/drop?name=mapbox-stagebase.access_token` |
| Venue coordinate backfill | Run one-time Nominatim geocode script now, or defer |
| Distance sorting | Include "Closest" sort chip in same build, or defer |
