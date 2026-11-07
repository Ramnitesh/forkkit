# Business web push notifications

The business notification bell and in-page toasts continue to work as before.
Background notifications use the browser Push API and the service worker, so
new orders, bookings and payments can reach a subscribed device when the site
is not open.

Alerts are created for customer-linked storefront orders/bookings, customer
cancellations, and payments recorded on an order. Orders entered by the
business in its POS do not generate a redundant new-order alert.

## Server configuration

Generate one VAPID key pair:

```powershell
npx web-push generate-vapid-keys
```

Set these server-side environment variables in local development and the
production host:

- `WEB_PUSH_PUBLIC_KEY` — the generated public key
- `WEB_PUSH_PRIVATE_KEY` — the generated private key; never expose or commit it
- `WEB_PUSH_SUBJECT` — a `mailto:` contact or the site's HTTPS URL

Restart the application after setting the variables. The private key is used
only by the server; authenticated browsers receive only the public key.

## Enable on a device

On the first signed-in business page, choose **Enable notifications**, then
allow the browser's permission prompt. Each browser/device needs its own
subscription. If permission was blocked, change it in the browser or device
notification settings.

The site must be served from HTTPS (localhost is allowed for development).
On iPhone/iPad, background web push requires iOS/iPadOS 16.4 or newer and the
site added to the Home Screen; open that installed app before enabling
notifications. Delivery while a device is offline depends on the browser and
operating system's push service and notification settings.
