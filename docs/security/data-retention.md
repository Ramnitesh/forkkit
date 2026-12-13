# Data retention

What the app keeps in tables that grow by themselves, and for how long. There is
no scheduled job: old rows are deleted while the app is being used.

## Rules in force

| Table | Holds | Deleted |
| --- | --- | --- |
| `error_events` | Grouped application errors, scrubbed | Not seen for 30 days |
| `customer_auth_events` | Storefront OTP and sign-in attempts, with phone | After 90 days |
| `storefront_visits` | Storefront page views | After 90 days |
| `notifications` | Store notifications | Read ones after 30 days |
| `customer_notifications` | Shopper notifications | Read ones after 30 days |
| `auth_rate_limits` | Request counters | When the window ends |
| `notification_push_subscriptions` | Push device addresses | When removed or no longer valid |

## Kept for ever today (proposed, not approved)

| Table | Holds | Proposal |
| --- | --- | --- |
| `platform_sessions` | Admin sign-in sessions | Delete 30 days after expiry |
| `platform_traffic_events` | Marketing site visits, with IP, city and sometimes owner name and phone | Delete after 180 days |
| `tenant_activity_events` | What store users did in the dashboard | Delete after 180 days |
| `notifications`, `customer_notifications` | Unread ones | Delete after 90 days |
| `order_events` | Order history | Keep: part of the order record |
| `platform_audit_log` | Admin actions | Keep: audit trail |

Deleting cannot be undone, so nothing in this list is removed until the periods
are approved. Orders, payments, wallet entries and invoices are business records
and are not covered here.

## What error records contain

A label, the error message, the stack and the URL path. No request body, header
or query string. Phone numbers, long numbers, emails, ids, tokens and database
passwords are replaced before saving. Names typed by a person could still appear
if a library puts them in an error message.
