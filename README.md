# Vistora marketplace demo

Run npm ci and npm run dev with Node 24. The storefront uses SQLite in .data/store.sqlite and supports demo checkout.

## Listing review

Set these server variables in .env.local and restart the server.

- VISTORA_SELLERS accepts comma-separated seller account email addresses.
- VISTORA_REVIEW_KEY accepts a private random key of at least 24 characters. Keep it outside version control. The review queue stays locked when this value is missing or too short.

Open Account > Seller center > Add product to submit a listing. At /admin, enter the review key to inspect pending products. Approve a listing to publish it or request changes with a reason. Sellers can reopen Seller center to see feedback, revise the details and attach a new photo. Existing published products remain visible.

The shared review key is for demo use. Email ownership verification and individual administrator accounts are pending.

## Browser tests

Run npm run build followed by npx playwright test with Microsoft Edge installed. Playwright starts a local server with a test database and test-only access settings.
