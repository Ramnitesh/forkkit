-- Money received on a membership, one row per payment (enrolment, due collected, top-up), so the
-- usage history can show how the credit grew. Memberships from before this table have no rows;
-- the usage history shows what they paid beyond these rows as one "earlier" payment.
CREATE TABLE IF NOT EXISTS membership_payments (
  id text PRIMARY KEY,
  "tenantId" text NOT NULL,
  "membershipId" text NOT NULL,
  amount numeric NOT NULL,
  "paymentType" text,
  kind text NOT NULL DEFAULT 'payment',
  "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS membership_payments_membership_idx ON membership_payments ("membershipId", "createdAt");
