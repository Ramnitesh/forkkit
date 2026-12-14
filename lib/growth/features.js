/* =========================================================
   FEATURE ACTIVATION ENGINE

   feature_activations is the single source of truth for what a
   tenant can use. One row per (tenant, feature), never deleted -
   expired features drop out of the sidebar but keep all data for
   renewal.

   The catalog itself (label, price, availability) lives in the
   `features` table, seeded from lib/business/modules.js. Platform admins own
   it via /platform/features. lib/business/modules.js stays the fallback so
   gating still resolves labels if the table is empty.

   Two independent kill switches stack:
     features.status = 'disabled'  → off for every tenant, globally
     tenants.status  = 'suspended' → the whole business is locked out
   ========================================================= */

export { getFeatureCatalog, getFeatureRecord, getRequiredFeatureKeys } from "./feature-catalog.js";
export {
  expireStaleActivations,
  getMissingPrerequisites,
  getActiveFeatures,
  getTenantFeatureStates,
  syncTenantFeatureCache,
  tenantHasFeature,
} from "./feature-access.js";
export { activateFeature, deactivateFeature, grantFeature, revokeFeature } from "./feature-activation.js";
export { getPlatformFeatureCatalog, updateFeature, setFeatureAvailability } from "./feature-admin.js";
export { getFeatureLabel, BASE_FEATURE_KEY, FEATURE_STATUSES } from "../business/modules.js";
