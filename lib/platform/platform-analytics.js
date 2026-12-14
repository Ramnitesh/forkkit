/*
 * Platform analytics: public traffic and store activity, recorded and reported.
 */
export {
  TRAFFIC_EVENT_TYPES,
  TRAFFIC_EVENT_LABELS,
  TENANT_ACTIVITY_EVENT_TYPES,
  TENANT_ACTIVITY_EVENT_LABELS,
  logTrafficEvent,
  logTenantActivity,
} from "./platform-event-log.js";
export { getTrafficSummary } from "./platform-traffic-summary.js";
export { getTrafficVisitors, getTrafficVisitorViews } from "./platform-traffic-visitors.js";
export {
  getTenantActivitySearch,
  getTenantActivityTimeline,
  getRecentActivity,
  getTenantActivityExport,
} from "./platform-tenant-activity.js";
