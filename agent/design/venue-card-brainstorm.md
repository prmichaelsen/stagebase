<!-- @scry.entry
id: research.venue-card-brainstorm~11c55d03
kind: research
status: active
weight: 0.6
tags:
  - "topic:stagebase"
  - "stagebase"
  - "topic:design"
  - "design"
  - "topic:brainstorm"
  - "brainstorm"
  - "scope:by-venue"
  - "by-venue"
  - "venue-card"
summary: >
  Art.brainstorm output for Stagebase's by-venue page venue card
  design. Five orthogonal categories: information hierarchy, layout
  geometry, schedule representation, visual texture, and in-card
  actions. Five A->B->C chains land on: tear-off time chip, letter-
  spaced marquee headline, vertical rule spine, neighborhood grouping,
  newsprint running text. Substrate pick: event-chips layout (variation
  3). Also: venue card design, by-venue layout, Stagebase venue list,
  schedule display, card variants, risograph, brainstorm 5x5.
rationale: >
  Needed to generate diverse venue card directions before building
  variation mocks, so the originator can pick a direction rather than
  just accepting the first implementation.
applies: >
  designing the by-venue page, choosing venue card layout, reviewing
  variation mocks for Stagebase, refining schedule display patterns
seeded_questions:
  - "What venue card directions were brainstormed for Stagebase?"
  - "venue card brainstorm by-venue Stagebase"
  - "What is the substrate pick for venue card variation?"
@scry.entry.end -->

# Brainstorm — venue card design for Stagebase's by-venue page

## A) Information hierarchy — what leads the eye
- Venue name dominates (display font, largest element on the card)
- Next-up event leads (the soonest upcoming mic is the hook)
- Category type leads (Blues / Comedy / Music makes the scan faster than
  the name)
- Mic count leads (a "3 mics" badge is the density signal before drilling
  in)
- Area/neighborhood leads (Phoenix / Tempe as the first anchor, then venue
  name below)

## B) Layout geometry — how the card is shaped
- Joined flat tiles: no gaps, collapsed shared borders, dense list
- Raised poster card: distinct card with an ink1 header band, body below
- Horizontal split: venue name + address in a left column, schedule rows
  in a right column
- Full-bleed typography: venue name as a massive Archivo Black headline
  behind minimal schedule rows
- Minimal stub: name + count + area only on the card, tap to expand

## C) Schedule representation — how the events are shown
- Text rows: "MON · 8:00 PM · Music mic" in a compact indented list
- Pill chips: each event as a horizontal chip "MON 8PM" that wraps
- Dots on a 7-day strip: circular dot markers on a horizontal week bar
- Badge stack: stacked small ink1 badges, one per mic type
- Single summary line: "Mon 8pm · Wed 7pm" collapsed to one line of text

## D) Visual texture — decorative layer
- Ink1 banner header on the venue card (option-B direction)
- Left accent bar: thicker left border in ink1 for each schedule row
- Risograph ink2 blob in the card corner (like the main event card hero)
- Dot-pattern swatch as a background element in the card header
- Pure typography: no decoration, white space and type scale alone

## E) Actions within the card
- No in-card actions — card is display only, tap navigates to venue detail
- Quick "Remind me" button alongside each schedule row
- Category tags that link to the category filter view
- Address with IcoPin that opens native maps
- "See all" link in the card footer that links to venue detail page

## Bonus — A → B → C chains

1. **venue card** → event poster → concert ticket stub → tear-off day+time
   chip for each mic (perforated-edge styling on the chip element)
2. **venue card** → bar's neon sign → lettered marquee → venue name as a
   wide-spaced all-caps marquee headline at the top of the card
3. **venue card** → open mic night → microphone stand → thin vertical rule
   as a visual spine on the left, with schedule items branching right
4. **venue card** → location pin on a map → geographic cluster → group
   venues under a neighborhood header with a large area code as decoration
5. **venue card** → gig guide → newspaper listings → newsprint-style
   running text: "Yucca Tap Room: Mon 8pm music mic; also open jam Fri 9pm"

## Substrate's pick

Variation 3 (event chips) is the strongest direction. The home page event
grid already trains the eye on the indigo category badge and time/name
hierarchy. Chips carry that vocabulary into the by-venue view without
adding new affordances; they also degrade cleanly on narrow screens
(chips wrap rather than truncate). The bold directions (display-type,
marquee) have more character but risk visual noise when multiple venues
stack in a list — heavy top elements compete with each other. The minimal
stub (B-last) is clean but loses the schedule at a glance, which is the
page's primary value.
