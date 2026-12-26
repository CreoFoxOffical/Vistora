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
