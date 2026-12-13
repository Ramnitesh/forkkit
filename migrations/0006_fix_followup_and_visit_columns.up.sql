-- The app creates tables only when they are missing, so two older shapes were
-- never corrected. Adds columns and relaxes a rule; removes nothing.
DO $$
BEGIN
  IF to_regclass('platform_followups') IS NOT NULL THEN
    ALTER TABLE platform_followups ADD COLUMN IF NOT EXISTS note text;

    -- An earlier shape kept the text in "title" and "notes".
    IF EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_schema = current_schema()
                  AND table_name = 'platform_followups' AND column_name = 'title') THEN
      UPDATE platform_followups SET note = COALESCE(NULLIF(notes, ''), title) WHERE note IS NULL;
      ALTER TABLE platform_followups ALTER COLUMN title DROP NOT NULL;
    END IF;
  END IF;

  -- A rename left new databases with "sharer" while the app writes "referrer".
  IF to_regclass('storefront_visits') IS NOT NULL THEN
    ALTER TABLE storefront_visits ADD COLUMN IF NOT EXISTS referrer text;
  END IF;
END $$;
