-- Fix v_chillroom city: Chandler → Tempe
-- The corporate site (thechillroom.com/locations/) confirms the AZ location is
-- 1320 E Broadway Rd Suite 108, Tempe AZ 85282. The seed migration 0002 had
-- city = 'Chandler'; migration 0005 fixed the address but missed the city.
-- Also fix the series description which still said "in Chandler".

UPDATE venues
SET city = 'Tempe',
    updated_at = unixepoch()
WHERE id = 'v_chillroom';

UPDATE series
SET description = 'Late night Sunday open mic at The Chill Room in Tempe.',
    updated_at = unixepoch()
WHERE id = 's_chillroom_su';
