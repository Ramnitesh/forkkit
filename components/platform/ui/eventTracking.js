"use client";

/**
 * Event tracking for Indocia platform.
 * Tracks user interactions, funnels, and attribution for analytics.
 */

// Track signup funnel events
export function trackSignupEvent(eventType, data = {}) {
  // In production, send to analytics endpoint
  console.log("Signup Event:", eventType, data);
  
  // Example: fetch("/api/analytics/signup", {
  //   method: "POST",
  //   body: JSON.stringify({ eventType, data, timestamp: Date.now() }),
  // });
}

// Track store creation events
export function trackStoreEvent(eventType, data = {}) {
  console.log("Store Event:", eventType, data);
  
  // Example: fetch("/api/analytics/store", {
  //   method: "POST",
  //   body: JSON.stringify({ eventType, data, timestamp: Date.now() }),
  // });
}

// Track tenant activity events
export function trackTenantEvent(eventType, data = {}) {
  console.log("Tenant Event:", eventType, data);
  
  // Example: fetch("/api/analytics/tenant-event", {
  //   method: "POST",
  //   body: JSON.stringify({ eventType, data, tenantId: data.tenantId, timestamp: Date.now() }),
  // });
}

// Track traffic attribution
export function trackTrafficSource(source, medium, campaign, url) {
  console.log("Traffic Source:", { source, medium, campaign, url });
  
  // Example: fetch("/api/analytics/traffic", {
  //   method: "POST",
  //   body: JSON.stringify({ source, medium, campaign, url, timestamp: Date.now() }),
  // });
}

// Track feature engagement events
export function trackFeatureEvent(featureKey, eventType, data = {}) {
  console.log("Feature Event:", { featureKey, eventType, data });
  
  // Example: fetch("/api/analytics/feature", {
  //   method: "POST",
  //   body: JSON.stringify({ featureKey, eventType, data, timestamp: Date.now() }),
  // });
}

// Track order/conversion events
export function trackOrderEvent(eventType, data = {}) {
  console.log("Order Event:", eventType, data);
  
  // Example: fetch("/api/analytics/order", {
  //   method: "POST",
  //   body: JSON.stringify({ eventType, data, timestamp: Date.now() }),
  // });
}

// Initialize tracking on component mount
export function initTracking(tenantId = null, userId = null) {
  // Store tenant/user context for all subsequent events
  // This could be stored in localStorage or a tracking context
  console.log("Tracking initialized:", { tenantId, userId });
  
  // Could set up persistent tracking context here
}

// Get current tracking context
export function getTrackingContext() {
  return {
    tenantId: typeof window !== "undefined" ? localStorage.getItem("indocia-tenant-id") : null,
    userId: typeof window !== "undefined" ? localStorage.getItem("indocia-user-id") : null,
    sessionId: typeof window !== "undefined" ? localStorage.getItem("indocia-session-id") : Date.now().toString(),
  };
}