-- A manager earns a percent of the paid revenue of the outlet they are tied to
-- (a manager with no outlet earns on the whole business). Earned rows go in
-- staff_commission_entries with the note 'outlet revenue', so they are told apart
-- from commission on tagged services.
ALTER TABLE users ADD COLUMN IF NOT EXISTS "managerCommissionRate" double precision;
