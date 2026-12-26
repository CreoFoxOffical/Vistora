# Persistent hosting

The demo runs with Node 24 and a persistent directory for SQLite and catalog images. Run one application instance with a local writable volume. Set VISTORA_DATA_DIR to an absolute path shared by the storefront and reviewer.mjs. Existing installations default to .data/store.sqlite. The app creates new tables at startup.

For a local container preview:

    docker build -t vistora .
    docker run --rm -p 127.0.0.1:3000:3000 -v vistora-data:/var/lib/vistora --env-file .env.local vistora

Use HTTPS for production-mode account cookies. Do not enable VISTORA_TEST in hosting environments. Store secrets in the host environment. No payment provider is required.

For a regular Node server run npm ci, npm run build and npm start. Use a persistent volume for VISTORA_DATA_DIR. Keep the reviewer command on that server. This app requires server actions, cookies and a writable database. A static export or an ephemeral Netlify function filesystem cannot persist the SQLite database. For a future Netlify frontend, first move database-backed operations to a persistent service.

## Logistics and order simulation

Seller center > Sales orders supports packing, manual tracking references and simulated pickups. Pickup slots and scan events are recorded locally. The demo does not purchase postage, contact a live courier or move funds. Review demo shipments and store-managed orders in /admin. Use synthetic contact and business details.

The VISTORA_SELLERS list remains available for initial demo sellers. Verified users can apply through Account. Review applications, catalog policy, customer restrictions, support escalations and content in the reviewer dashboard. Approval is a manual decision. A business reference is not independently verified.

The store uses SQLite transactions for order allocation and inventory changes. Keep the database, WAL and shared memory files together. Use the SQLite backup API to copy an active database, or stop the process before moving the data directory.

For a local restart check, run `npm run build` followed by `node check-storage.mjs`. The check starts the production server twice against a temporary database and verifies a listing image after restart.

## Shipping rules and statements

The most specific matching PIN prefix sets availability, standard shipping cost, free shipping threshold and delivery time. Set the express price to -1 to disable express delivery for a zone. Unmatched PINs use the demo rates. Checkout recalculates the quote on the server.

The reviewer can set category commissions. Each order records the applicable rate and return window at checkout. Seller statements show simulated earnings after discounts, fees, cancellations and returns.

## Optional tracking endpoint

Set VISTORA_TRACKING_TOKEN to a random server secret of at least 32 characters. The endpoint returns 503 when disabled. Send requests over HTTPS from a trusted server using the shipment reference shown in Sales orders.

    POST /api/shipping/events
    Authorization: Bearer <secret>
    Content-Type: application/json

    {"eventId":"scan_123","reference":"<shipment reference>","status":"Out for delivery"}

After dispatch, send `Out for delivery` followed by `Delivered`. For an unsuccessful attempt send `Delivery failed` after `Out for delivery`, then `Retry scheduled` before the next `Out for delivery`.

Use a unique event ID per scan with up to 100 letters, digits, underscores or hyphens. Retry the same payload with the same ID. Both the first successful update and an identical retry return 200. A conflicting ID or invalid status transition returns 409. An unknown reference returns 404 and invalid credentials return 401.

## Courier pickup connector

The storefront defaults to demo pickups. Set `VISTORA_PICKUP_TOKEN` only after connecting a trusted booking worker. Use a dedicated random bearer token of at least 32 characters, separate from the tracking token. The worker receives delivery addresses and buyer phone numbers. Keep credentials on the server, use HTTPS and exclude response bodies from logs. The API returns 503 when disabled and 401 when authentication fails.

The worker polls the following endpoint with its pickup token.

    GET /api/shipping/pickups
    Authorization: Bearer <pickup token>

The response contains up to 25 pending jobs in revision order. Use `?after=25` to continue after revision 25. Start each polling pass at zero to retry unfinished work. A booking job includes the following fields.

    {
      "revision": 25,
      "action": "book",
      "reference": "VS-EXAMPLE",
      "slot": "2027-02-18 09-13",
      "timeZone": "Asia/Kolkata",
      "weightGrams": 400,
      "origin": {"shop":"Demo Shop","contact":"9000000000","street":"Demo road","pin":"400001"},
      "destination": {"name":"Demo buyer","phone":"9000000001","street":"Example street","city":"Mumbai","state":"Maharashtra","pin":"400002"}
    }

For allowlisted sellers without a pickup address, map `origin.locationId` to a registered origin in the worker. It is the SHA-256 hex digest of the normalized seller email. Confirm bookings only after the carrier accepts them. The seller must refresh Sales orders to see the waybill and enable shipping. Buyers can refresh tracking in My orders.

    POST /api/shipping/pickups
    Authorization: Bearer <pickup token>
    Content-Type: application/json

    {"reference":"VS-EXAMPLE","revision":25,"carrier":"Demo Express","waybill":"AWB-100"}

Use one worker per store. Treat the reference as the stable parcel identifier and the revision as the operation ID. Persist the provider booking ID against the reference. Apply a newer book revision for the same reference as a reschedule. A cancel job contains only action, revision and reference. Cancel any existing collection, then acknowledge with just the reference and revision. A cancelled order queues cancellations for all connected pickups. Manual and simulated shipments stay outside this queue.

An identical confirmation returns 200 again. A superseded revision or a conflicting confirmation returns 409. Reconcile with the latest job before retrying. A missing reference returns 404. Use the store reference for subsequent tracking events. The connector requires a separate worker to translate these requests into the chosen provider’s API calls.
