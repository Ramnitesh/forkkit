ALTER TABLE tenants DROP COLUMN IF EXISTS "loyaltyMaxRedeemPercent";
ALTER TABLE tenants DROP COLUMN IF EXISTS "loyaltyMinRedeemPoints";
ALTER TABLE tenants DROP COLUMN IF EXISTS "loyaltyMinOrderToEarn";
ALTER TABLE tenants DROP COLUMN IF EXISTS "loyaltyRedeemEnabled";
