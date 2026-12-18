# RentLedger

RentLedger is a single-property rental management server for units, tenants, leases, payments, expenses, maintenance and signed agreement records.

## Production deployment

The application needs a persistent server with HTTPS. GitHub Pages serves the public information page and cannot run the API or database.

Follow the [production deployment guide](rentledger-platform/README.md) to configure Docker Compose, your domain and the first administrator account. Sign in at `https://YOUR_DOMAIN/login` once the server is running.

## Verification

From `rentledger-platform`, run `npm test` with Node.js 24 or newer. Review the [security and operations guidance](rentledger-platform/API-SECURITY.md) before handling tenant information.

## Data protection

Keep the database and backups private and encrypted. Configure independent security review, edge protection, MFA and tested off-host backups before internet exposure. Do not commit environment files or tenant records.
