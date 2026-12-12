-- Weekly roundup categories filter.
-- Adds roundup_categories TEXT to reminders for weekly_roundup-kind rows.
-- NULL means "all categories"; a JSON array e.g. '["comedy","music"]' means
-- only send events matching those categories.
ALTER TABLE reminders ADD COLUMN roundup_categories TEXT;
