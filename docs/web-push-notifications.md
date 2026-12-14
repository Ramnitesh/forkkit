# Business and customer web push notifications

Business alerts and customer order updates use the browser Push API and the
service worker. Customers are asked to allow notifications after signing in;
they can also enable them from the storefront notification bell. Each browser
or device needs its own subscription.

Alerts are created for customer-linked storefront orders/bookings, customer
cancellations, and payments recorded on an order. Orders entered by the
business in its POS do not generate a redundant new-order alert. Owners and
managers receive tenant-wide business alerts; staff receive only alerts for
orders assigned to them.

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

## Enable on a business device

On the first signed-in business page, choose **Enable notifications**, then
allow the browser's permission prompt. Each browser/device needs its own
subscription. If permission was blocked, change it in the browser or device
notification settings.

To verify a business device, open the notification bell and choose **Send test
notification**. A test-only push is sent to that signed-in business device after
about 12 seconds. It does not create an order, a customer alert, or a regular
business notification-feed entry.

## Business alert sounds

Open **Settings → Alerts** to choose and preview the new-order sound. The
selected sound repeats for up to 60 seconds while the business app is open;
payments, bookings, and other alerts use a short normal chime. **Off** disables
in-app alert sounds and requests silent push notifications where supported.
The short customer-side chime is also available as a business sound choice.

Browsers do not let a PWA choose a custom lock-screen sound. With the app
closed, the operating system uses its configured notification sound (or keeps
the alert silent when the browser supports the Off preference).

## Customer storefront alerts

After signing in to a storefront, choose **Allow notifications** when prompted.
The permission request must follow that button tap; browsers do not allow a
website to request notification permission silently in the background.
Customers can dismiss the prompt and enable alerts later from the bell menu.

The site must be served from HTTPS (localhost is allowed for development).
On iPhone/iPad, background web push requires iOS/iPadOS 16.4 or newer, the site
added to the Home Screen, and notifications enabled for the installed web app.
Open that installed app before enabling notifications. Android users should
allow site notifications in the browser and device settings.

The browser/operating system controls lock-screen display, sound, vibration,
and Focus/Do Not Disturb behavior. Web Push can request a visible notification
but cannot override silent mode or force a sound when the device has disabled
notification sounds. While the storefront is open, new updates also play an
in-page chime after the user has interacted with the page.

## How open pages stay current

Nothing checks the server on a timer. A bell loads when its page opens, when a
push for its side arrives (the service worker tells open pages) and when it is
clicked. The Orders page and the WhatsApp history reload from their refresh
buttons. A device without push therefore does not ring or update by itself; the
dashboard says so.

A browser holds one push subscription per web address. On one address, such as
localhost, the dashboard and a storefront in the same browser replace each
other's subscription.
