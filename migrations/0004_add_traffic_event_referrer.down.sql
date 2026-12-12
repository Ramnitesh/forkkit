-- Nothing to undo: older databases had "referrer" before this migration, and
-- dropping it would delete their recorded traffic sources.
SELECT 1;
