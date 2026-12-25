# Vistora marketplace demo

Run npm ci and npm run dev with Node 24. The storefront uses SQLite in .data/store.sqlite and supports demo checkout.

## Listing review

Set VISTORA_SELLERS in .env.local to a comma-separated list of seller email addresses and restart the server. Email ownership verification is pending.

Register a separate reviewer account through Account. Confirm the account belongs to the intended reviewer before granting access. From the project directory on the server that hosts the SQLite database, run:

    node reviewer.mjs grant reviewer@example.com

The reviewer must sign in again, then visit /admin and choose Open queue. The old shared review key no longer grants access. Reviewers can see the last 30 decisions. They cannot review their own listings.

Sellers submit products through Seller center. Reviewers can approve a product or request changes with feedback. Sellers can reopen Seller center to revise a submission and attach a new image.

To remove reviewer access, run:

    node reviewer.mjs revoke reviewer@example.com

Both commands expire all sessions for the selected account.

## Browser tests

Run npm run build followed by npx playwright test with Microsoft Edge installed. Playwright starts a local server with a test database and test-only access settings.
