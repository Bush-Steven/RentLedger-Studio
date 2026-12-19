# RentLedger production deployment

RentLedger is a single-property rental management server for units, tenants, leases, payments, expenses, maintenance, agreements and audit records. The server stores records in SQLite. The application requires Node.js 24 or newer, or Docker with Compose.

## Deploy with Docker Compose

1. Provision one Linux host with Docker Compose, persistent storage and a public domain. Point the domain's DNS to the host and allow inbound TCP ports 80 and 443. Restrict SSH to trusted administrators.
2. Copy `.env.example` to `.env`. Set `DOMAIN` to the domain only, for example `rent.yourcompany.co.ke`. Set `INITIAL_ADMIN_EMAIL` to your own email and `INITIAL_ADMIN_PASSWORD` to a unique password of at least 16 characters. Keep `.env` private and outside version control.
3. Run `docker compose up -d --build` from this directory. Check `docker compose ps` and `docker compose logs app caddy`. Caddy obtains HTTPS certificates when DNS and ports are configured.
4. Open `https://YOUR_DOMAIN/login` and sign in with the owner account. Set the property name and currency in Settings. Add units and tenants, then create leases. Create manager accounts under Account → Manage team accounts.
5. Remove the initial email and password from `.env` after successful setup and run `docker compose up -d --force-recreate app`. The existing account and records remain in the persistent volume.

The app port is private to the Compose network. The named `app_data` volume contains the database. Keep one app replica per volume. Never use `docker compose down -v` on a live installation.

## Run behind an existing HTTPS proxy

Install Node.js 24 or newer. Set `PUBLIC_ORIGIN` to the exact HTTPS origin with no path or trailing slash, `DATABASE_PATH` to an absolute persistent file path, `HOST` to a private interface, and `PORT` as needed. Set the initial admin credentials only for the first startup, then run `npm start`. The entry point always enforces production mode. Terminate TLS at your trusted proxy and forward to the private application port. Set `TRUST_PROXY=1` only if the app is reachable exclusively through a trusted proxy that sanitizes forwarding headers. Remove bootstrap credentials from the environment after initialization.

## Operations

- Run `npm test` before deployment and upgrades. Back up and test upgrades in staging first.
- Take a complete online backup with `docker compose exec app node backup.js /data/backup-YYYY-MM-DD.sqlite`, then copy it off-host with `docker compose cp app:/data/backup-YYYY-MM-DD.sqlite ./backup-YYYY-MM-DD.sqlite`. Use a unique filename for each backup. Encrypt and restrict off-host copies and schedule backups and restoration drills.
- To restore a full database, stop the app, preserve the current volume, replace the database with the verified backup and remove stale WAL and SHM files while the app is stopped. Restore ownership to the container's node user before restarting. Workspace JSON exports omit accounts, sessions and agreement snapshots and are not full backups.
- Monitor host capacity, HTTPS renewal, health checks, authentication failures and backup jobs. Patch the host and rebuild images regularly. Use encrypted host storage and a retention policy for tenant information.
- Public deployment still needs an independent security assessment, edge rate limiting and an identity layer with MFA. Built-in rate limits are process-local and reset on restart. Restrict access at the network edge until these controls are in place. See [API security](API-SECURITY.md).

## Records and billing

New leases use daily proration for partial calendar months. Existing leases retain their previous full-month billing policy. Active and ended lease financial terms are locked to preserve historical calculations. Create a new lease for a renewal. Record the actual end date when ending a lease early. Payments are manually recorded and allocated to a billing month. There is no automatic bank or M-Pesa reconciliation.

## Business intelligence

Open Analytics to inspect six or twelve months of rental performance, filter by unit or reporting month, and export the displayed trend as CSV. Select a chart month or unit to drill into its results. Reports are calculated from the records currently in the workspace using a background browser worker, with a local fallback when workers are unavailable.

- Rent received uses receipt dates and excludes deposits. Scheduled rent follows the lease's billing policy. Collection rate compares rent allocated to the selected month with scheduled rent, capped per lease.
- Outstanding is cumulative through the reporting month. Occupancy uses lease dates at month end, or today for the current month. The report excludes pending leases from scheduled charges.
- Net operating cash is rent received less recorded expenses. Expenses have no unit allocation, so unit reports omit expenses and net cash. Reports reflect the current records and do not reconstruct past edits.
- Analytics run locally without sending data to an external BI service. CSV exports contain aggregate financial data and should be stored securely.

## Agreements

Owners and managers can open Leases → Contracts & agreements. Written Kenyan residential clauses are included. Enter the parties and property details, review the terms, and print or save as PDF for handwritten signatures. The owner or manager can prepare an email, WhatsApp or SMS draft with a revocable 72-hour link. Anyone holding the link can read the contract until it expires or is revoked. Messages are sent through the user's own messaging application. Keep signed copies securely outside RentLedger and record the signing date in the app.

Have a Kenyan advocate review the agreement and applicable notice, stamping and registration requirements before signing.

## Notifications

The notification bell shows payment, maintenance and lease events. Enable sounds in Notifications to play tones while the app is open. Browser permissions and device settings can suppress audio. There are no background push notifications or automatic email or SMS alerts.

## Access

Admins manage all records, settings and accounts. Managers manage property records and agreements. Accountants edit payments and expenses. Viewers have read-only access. Tenant contact and identity details are withheld from accountant and viewer responses.
