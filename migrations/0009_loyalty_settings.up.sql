-- Extra loyalty controls per business (pointsRate / pointValue already exist).
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS "loyaltyRedeemEnabled" boolean NOT NULL DEFAULT true;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS "loyaltyMinOrderToEarn" numeric NOT NULL DEFAULT 0;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS "loyaltyMinRedeemPoints" integer NOT NULL DEFAULT 0;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS "loyaltyMaxRedeemPercent" integer NOT NULL DEFAULT 100;
