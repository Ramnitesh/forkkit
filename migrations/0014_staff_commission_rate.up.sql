-- Optional commission (percent of the payments collected on a member's orders and bookings),
-- shown as "earned" on the team member's details. NULL = no commission set.
ALTER TABLE users ADD COLUMN IF NOT EXISTS "commissionRate" numeric(5,2);
