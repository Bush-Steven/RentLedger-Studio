# RentLedger

[Open the browser workspace](https://bush-steven.github.io/RentLedger-Studio/).

The GitHub Pages workspace stores records in this browser's local database. It has no user authentication, server backups, shared accounts or cross-device synchronization. Anyone with access to the browser profile can access the records. Use non-sensitive information only.

## Using the browser workspace

Add units and tenants, create leases, record payments and expenses, track maintenance and prepare written tenancy agreements. Use the Account button to export a complete local backup or restore one. If an earlier browser workspace was saved on this site, Account offers an explicit recovery option.

Agreements can be printed or saved as PDF. Email, WhatsApp and SMS drafts require you to attach the document yourself. Private agreement links require the hosted server. Export records for hosted RentLedger from Account to obtain a workspace JSON file. That export excludes agreement snapshots, which remain in the complete local backup and can be downloaded individually.

Browser data can be lost when site data is cleared or the browser profile is removed. Keep backups in a secure location.

## Hosted production server

For authenticated multi-user access and persistent server storage, follow the [production deployment guide](rentledger-platform/README.md). The server requires an HTTPS domain and persistent storage. See the [security guidance](rentledger-platform/API-SECURITY.md) before handling tenant information.

## Build and test

With Node.js 24 or newer, run `node scripts/build-pages.cjs` from the repository root to regenerate the static workspace. Run `npm test` from `rentledger-platform` to verify the server.
