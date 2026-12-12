-- Migration 0014: add source_note to series
-- A single public-facing sentence written by the data tracks saying where
-- this listing's information comes from and how it was checked.
-- Examples: "The venue posted this on its Instagram on Dec 9."
--           "Listed on the bar's own events calendar, checked Dec 11."
-- Written by stagebase-scout (new series) and stagebase-validator (backfill).
-- Rendered on the detail page in .src-why instead of a hard-coded STATUS_DESC.

ALTER TABLE series ADD COLUMN source_note TEXT;
