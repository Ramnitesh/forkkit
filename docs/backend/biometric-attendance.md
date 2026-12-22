# Fingerprint attendance (ZKTeco / eSSL)

Staff mark attendance on a wall-mounted fingerprint device. The device pushes
each punch to our server ("ADMS" push), and we write it into `staff_attendance`.

## How punches become attendance
- First punch of the day = check-in. Later punches move check-out to the latest.
- Punches within 2 minutes of the last one are ignored (double taps).
- Device time is read as India time. Set the device clock correctly.
- Rows written this way have `note = 'biometric'`.
- A punch from a fingerprint ID nobody owns is stored with a NULL `"userId"`
  and applied when the ID is assigned (`replayUnmatchedPunches`).

## Availability and price
Sold as the **Fingerprint Attendance** feature (`biometricAttendance`, requires
Teams & Staff), ₹499 a year, editable in /platform/features. It is priced
below Teams & Staff (₹599) because it only adds an input source to the
attendance Teams already has, and the business buys the device too. It is recommended
at signup for industries with floor staff (food, salon/spa, gym, hotel, laundry
and similar; see `lib/business/industry-setup.js`). Without it active, the
device endpoints answer 403 and the "require device" setting is ignored, so a
lapsed feature never locks staff out.

## Setting up a device
1. On the device, enrol each person's finger and note the **user ID** it assigns.
2. Team & Staff → Settings → Fingerprint attendance → **Add device**: a name and
   the **serial number** (device menu: System Info / Device Info).
3. Same card, **Fingerprint IDs**: enter each member's device user ID and save.
4. On the device: Comm. / COMM → **Cloud Server Setting** (menu names vary):
   - Server address: our domain (e.g. `indocia.in`)
   - Server port: `80` (`443` only if the device supports HTTPS)
   - Enable domain name / proxy: off
5. Within a minute the device shows "last seen" in the card. Punch once to test.
6. Optional: turn on **Require fingerprint device** to stop self check-in from
   staff logins. Manager and owner overrides keep working.

## USB-only models (e.g. ZKTeco LX50)
Some models have no network (the LX50 manual lists USB host only) and cannot
push. Use the file import instead:
1. On the device: Menu > USB Disk > Download > Attendance Data, with a USB drive
   plugged in. This writes a text file of punches (`*_attlog.dat`).
2. Team & Staff > Settings > Fingerprint attendance > **Import file** on the device.
3. Attendance appears after the import, not live. Importing the same file again
   adds nothing. Import at least daily, or leave "Require device" off, because
   that setting stops staff checking in from their own login.
For live attendance, use a model whose spec lists TCP/IP with ADMS / Push.

## Troubleshooting
Registering a serial in Indocia only allows it; the **device** must be pointed
at our server (Cloud Server Setting) before anything arrives.
- Device not "last seen": it cannot reach the server. A local `npm run dev` is
  not reachable from the device; use the deployed domain, or the computer's LAN
  IP with port 3000 on the same Wi-Fi.
- Port 80 redirecting to HTTPS: many ZKTeco firmwares do not follow it, so
  `/iclock/*` must be served over plain HTTP (a hosting rule, not app code).
- Serial mismatch: it must equal the device's serial exactly. The server logs
  `ADMS request from unregistered serial ...` for unknown serials.
- Seen but no attendance: the member's Fingerprint ID must equal the device user
  ID and be saved. Punches from unassigned IDs are listed and applied once
  assigned. The Fingerprint Attendance feature must be active.
- No Cloud Server / ADMS menu: the model is offline-only and not supported.

## Security notes
- The device sends only its serial number as credential, over plain HTTP on most
  models. Treat serials as secret-like. An unregistered or paused serial gets
  403 and nothing is stored. Requests are rate limited per serial and IP.
- A serial can be registered by one business only.

## Technical
- Devices hard-code `/iclock/*`; `next.config.js` rewrites it to
  `/api/adms/iclock/*` (`cdata` handshake and ATTLOG upload, `getrequest` poll).
- Only the `ATTLOG` table is stored; others are acknowledged and dropped.
- Tables: `attendance_devices`, `attendance_punches` (unique per device, PIN and
  time, so retries are safe); `users."biometricPin"`.
- Code: `lib/business/biometric-attendance.js` (pure rules),
  `lib/business/biometric-ingest.js` (database),
  `app/api/_lib/adms-device.js` (device auth).
- The handshake reply was written from the ADMS protocol, not tested on
  hardware. Verify on the first real device.
