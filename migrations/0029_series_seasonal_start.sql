-- Start times that differ by month, e.g. summer hours:
-- [{"months":[6,7,8,9],"start_time":"19:00"}]. NULL = series.start_time all year.
-- Read through src/lib/seasonal.mjs.
ALTER TABLE series ADD COLUMN seasonal_start TEXT;
