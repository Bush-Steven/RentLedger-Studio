# RentLedger Platform

A single-property, multi-user rental management application. The architectural dashboard includes units, tenants, leases, rent ledgers, payments, expenses, maintenance, statements, analytics and an audit log. SQLite stores records and accounts on the server.

## Windows live preview

With Node.js 24 or newer installed, double-click `Start-Login-Preview.cmd` in this folder. Keep the window open and visit http://127.0.0.1:3217/login.

The preview server creates an in-memory workspace and two demonstration accounts.

| Role | Email | Password |
| --- | --- | --- |
| Owner | owner@rentledger.test | LocalPreviewOwner2026! |
| Manager | manager@rentledger.test | LocalPreviewManager2026! |

The preview listens only on the local computer. Records reset when it stops. Use the regular server and a persistent database for actual property records. The preview credentials must never be used for production.

## Local development

Use Node.js 24 or newer. No third-party npm packages are required.

PowerShell example

```powershell
$env:INITIAL_ADMIN_EMAIL = "admin@example.com"
$env:INITIAL_ADMIN_PASSWORD = "replace-with-a-unique-long-password"
npm start
```

Open http://localhost:3000/login to access the owner and manager sign-in page. The first startup creates the administrator (owner) and an empty property workspace. Set property details in Settings. The bootstrap credentials are ignored once any user exists. Remove the environment variables after initial setup.

To give a manager access, sign in as the owner, open Account, select Manage team accounts, and create an account with the manager role. Both roles use the same sign-in page and receive permissions from their assigned account.

For other shells, set the equivalent environment variables before starting. Set `DATABASE_PATH`, `PORT` and `HOST` to override local defaults.

## Deploy with Docker Compose

1. Provision a host with Docker Compose, a public domain pointing to it, and inbound ports 80 and 443 available.
2. Copy `.env.example` to `.env`. Set `DOMAIN`, `INITIAL_ADMIN_EMAIL` and a unique `INITIAL_ADMIN_PASSWORD` of at least 12 characters. Keep this file private.
3. Run `docker compose up -d --build`.
4. Open `https://YOUR_DOMAIN` and sign in. Caddy obtains TLS certificates when DNS and ports are configured correctly.
5. Remove the bootstrap password from `.env` after initialization and recreate the app with `docker compose up -d --force-recreate app`. Use Account to create team accounts and change the initial password.

The app runs behind Caddy and is not directly exposed. The named volume `app_data` holds the database. Preserve it during upgrades. This deployment supports one app replica on one host.

## Roles

| Role | Access |
| --- | --- |
| Admin | All records, settings, backups and team accounts |
| Manager | Manage property records and view audit history |
| Accountant | Manage payments and expenses, read financial records and tenant names |
| Viewer | Read dashboards and records with tenant details limited to names |

Admins manage accounts from the Account button. Password changes revoke existing sessions. Account creation and changes are audited. Admins should share temporary passwords through a secure channel.

## Kenya tenancy agreements

Owners and managers can open **Leases → Agreements**, or select **Agreement** on a lease. Prepare a draft using the lease, tenant and unit records, then complete the landlord details, service addresses, payment terms, utilities, deposit terms, notice terms, house rules and inventory. Add joint tenant names one per line if needed.

Preview the saved snapshot and select **Print / save PDF**. Each signatory has a signature and witness block. Arrange for the witness to be present when that person signs. After all parties have signed, record the signing date in RentLedger. Keep the actual signed paper or scanned copy securely outside this application. Recording a date does not verify or upload a signature.

Use **Share by email or phone** on the contract preview to prepare an email, WhatsApp or SMS draft. On a production HTTPS deployment, the owner or manager can create a 72-hour read-only link. Anyone holding the link can read the contract. Active links can be revoked from the sharing screen. The sender opens the chosen messaging app and sends the draft there.

The local and GitHub Pages previews cannot host private links. Download the contract file and attach it to the message, or print it to PDF first. Device file sharing is available where supported. Messages are prepared in the user's own application. RentLedger does not send email or SMS automatically.

The template is for Kenyan residential tenancies and requires review by a Kenyan advocate before use. Confirm applicable notice, deposit, stamping, registration and execution requirements for the particular tenancy. The template does not determine whether the Rent Restriction Act applies. Later changes to a lease do not alter an existing agreement snapshot. Prepare a new draft for revised terms.

Agreement snapshots are included in full SQLite backups. Workspace JSON exports do not include them. Only admins and managers can access agreements.

## Notifications and sounds

The bell shows payment and maintenance events, upcoming lease expirations and monthly rent still due after the fifth day. The server scans every 15 minutes and when notifications are requested. Each event is deduplicated; read status is per user.

Select **Enable sounds** in Notifications to enable distinct tones. Browsers require a user gesture to unlock audio. Sounds play while the application is open and polling. They may be suppressed by browser or device settings. This release does not send email, SMS or background push notifications.

## Data and backups

Use Settings to export or restore workspace JSON. A restore replaces workspace records and settings and creates server audit entries. Account credentials, sessions, notifications and the original audit history are not restored from JSON. Legacy RentLedger backups can be imported by an administrator.

For a complete database backup, use the SQLite online backup utility

```sh
docker compose exec app node backup.js /data/backup-2026-12-18.sqlite
```

Copy the backup off the host to encrypted, access-controlled storage. Do not rely on a backup stored only in the application volume. Schedule backups externally and test restoration regularly.

For example, copy the backup from the container with `docker compose cp app:/data/backup-2026-12-18.sqlite ./backup-2026-12-18.sqlite`.

To restore a full backup, stop the application, preserve the current volume, and replace the database in the volume with the backup. Remove stale SQLite WAL and SHM files only after the app is stopped and the replacement is verified. Restore ownership to the container's `node` user before restarting. Full backups contain password hashes and private tenant data.

## Security and operations

See the [API security review](API-SECURITY.md) for the route inventory, test coverage and deployment limitations.

New passwords use salted scrypt with increased work settings. Existing hashes remain compatible and can be upgraded by changing the password. Sessions use random tokens stored as hashes, HTTP-only SameSite cookies, CSRF checks, an eight-hour maximum lifetime and a 30-minute idle timeout. Production cookies use the Secure and __Host- protections and require HTTPS. Login attempts are limited by IP and account, with bounded concurrent password verification. Password changes are rate limited as well.

The server validates record fields, sizes and relationships and uses SQLite transactions with revision checks to prevent lost updates. Tenant contact and identity values are redacted from new audit snapshots and from audit responses. Older database files and backups may still contain historical sensitive values. Protect them accordingly.

Upgrading from the earlier session schema invalidates existing sessions. Users must sign in again. Back up the database before upgrading and test the upgrade in staging.

The Compose deployment trusts the forwarding header from its private Caddy proxy for login rate limiting. Only set `TRUST_PROXY=1` when the application is reachable exclusively through a trusted proxy that sanitizes forwarding headers.

Before handling real tenant data, arrange encrypted host storage, restricted backups, monitoring, patching, a retention policy and an independent security review. This release has no MFA, external identity provider or automated disaster recovery. Rate limits are process-local and reset on restart. Add a trusted edge rate limiter and MFA for an internet deployment. Avoid collecting ID numbers unless necessary. Do not expose the app directly to the internet or run multiple replicas against the same SQLite volume.

## Accounting assumptions

Rent is charged for every calendar month touched by a non-pending lease, without daily proration. Editing a lease rent changes historical calculated charges. Receipts are allocated to a billing month. Deposits and refunds are tracked separately. Payments are manually recorded. There is no live M-Pesa or bank connection.

## Tests

Run `npm test` to exercise authentication, CSRF, roles, record validation, concurrent revisions, audit events and notifications.

## Photo credit

The illustrative architectural photograph is from [Unsplash](https://images.unsplash.com/photo-1600585154340-be6161a56a0c) under the [Unsplash License](https://unsplash.com/license). Replace it in Settings with a photo of your property.
