export const RANGES = [
  { days: 7, label: "7 days" },
  { days: 14, label: "14 days" },
  { days: 30, label: "30 days" },
];

export const TEMPLATE_LABELS = {
  restaurant: "Restaurant",
  cafe: "Café",
  bakery: "Bakery",
  salon: "Salon",
  spa: "Spa",
  tiffin: "Tiffin",
  cloud_kitchen: "Cloud Kitchen",
  fresh_market: "Fresh Market",
  other: "Other",
};

export function templateLabel(value) {
  return TEMPLATE_LABELS[value] || value || "Other";
}

export const RECENT_LABELS = {
  login: "Signed in",
  page_view: "Viewed a page",
  plan_chooser_open: "Opened the plan chooser",
  feature_manage_open: "Opened feature settings",
  feature_interest: "Showed interest in a feature",
  dashboard_error: "Dashboard error",
  payment_submitted: "Submitted a plan payment",
  feature_requested: "Requested a feature",
  feature_deactivated: "Turned off a feature",
  free_plan_activated: "Activated the free plan",
};

export const VISITOR_EVENT_LABELS = {
  page_view: "Opened a page",
  signup_attempt: "Started signup",
  signup_otp_sent: "OTP sent",
  signup_verification_attempt: "Entered OTP verification",
  signup_completed: "Business created",
  signup_failed: "Signup failed",
  login_attempt: "Started customer login",
};

export function visitorJourneyStatus(visitor) {
  switch (visitor?.lastEventType) {
    case "signup_completed":
      return {
        title: "Business created",
        detail: visitor.tenantSlug
          ? `Created store: ${visitor.tenantSlug}`
          : "Signup completed successfully",
        tone: "bg-emerald-50 text-emerald-700",
      };
    case "signup_failed":
      return {
        title: "Signup problem",
        detail: "Stopped during OTP verification or business creation",
        tone: "bg-rose-50 text-rose-700",
      };
    case "signup_verification_attempt":
      return {
        title: "Waiting after OTP",
        detail: "Entered OTP verification but did not complete business creation",
        tone: "bg-amber-50 text-amber-700",
      };
    case "signup_otp_sent":
      return {
        title: "Stopped at OTP",
        detail: "OTP was sent, but verification did not happen",
        tone: "bg-amber-50 text-amber-700",
      };
    case "signup_attempt":
      return {
        title: "Signup started",
        detail: "Did not reach the OTP-sent step",
        tone: "bg-orange-50 text-orange-700",
      };
    default:
      return {
        title: "Only browsing",
        detail: "Viewed pages but did not start signup",
        tone: "bg-slate-100 text-slate-700",
      };
  }
}
