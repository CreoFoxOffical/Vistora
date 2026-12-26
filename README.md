# Vistora marketplace demo

Run npm ci and npm run dev with Node 24. The storefront uses SQLite in .data/store.sqlite and supports demo checkout.

## Listing review

Verified customers can apply through Account. A reviewer can approve applications in /admin. To set up initial sellers, set VISTORA_SELLERS in .env.local to a comma-separated list of seller email addresses and restart the server. These sellers also need to verify their email.

See [Persistent hosting](HOSTING.md) for storage, shipping rules and the optional tracking endpoint.

Register a separate reviewer account through Account and verify its email. Confirm the account belongs to the intended reviewer before granting access. From the project directory on the server that hosts the SQLite database, run:

    node reviewer.mjs grant reviewer@example.com

The reviewer must sign in again, then visit /admin and choose Open queue. The old shared review key no longer grants access. Reviewers can see the last 30 decisions. They cannot review their own listings.

Sellers submit products through Seller center. Reviewers can approve a product or request changes with feedback. Sellers can reopen Seller center to revise a submission and attach a new image.

To remove reviewer access, run:

    node reviewer.mjs revoke reviewer@example.com

Both commands expire all sessions for the selected account.

## Browser tests

Run npm run build followed by npx playwright test with Microsoft Edge installed. Playwright starts a local server with a test database and test-only access settings.


## Email delivery

Set SMTP_HOST, SMTP_USER, SMTP_PASSWORD and SMTP_FROM in .env.local. Use a sender authorized by the provider. Restart the server. Delivery uses SMTP over TLS on port 465. Keep credentials out of source control.

Sign in, open Account and select Verify email. Enter the six-digit code in the same browser session within ten minutes. Each code allows five attempts. Requests are limited to one per minute per account. Verification signs out other sessions for that account.

Customer shopping works without email delivery. Seller and reviewer tools require a verified account. Playwright uses an isolated local test inbox. Never enable VISTORA_TEST on a deployed server.

## Password recovery

Open Account > Forgot password and enter the verified email address. Paste the single-use code from the email and choose a new password. Codes expire after 15 minutes. A successful reset signs out all sessions and clears pending verification codes. Recovery uses the SMTP settings above.
