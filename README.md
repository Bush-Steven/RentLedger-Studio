# RentLedger Studio

## GitHub Pages demo

[Open RentLedger](https://bush-steven.github.io/RentLedger-Studio/) to explore the browser-only demo. Choose a demo owner or manager on the sign-in screen. Demo data stays in the current browser. Never enter real credentials or tenant information.

GitHub Pages hosts static files. The secure multi-user platform requires the Node.js server and persistent SQLite storage described below.

To refresh the published demo after changing the platform UI, run `node scripts/build-pages.cjs` from the repository root, then `node scripts/test-pages.cjs`. Commit the generated `index.html`, `pages/` and `.nojekyll` files to publish them.

Apartment rental management for owners and property managers. The deployable platform brings units, tenants, leases, payments, expenses, maintenance and reporting into one workspace.

Kenyan residential tenancy agreements can be prepared under **Leases → Agreements**. Print or save them as PDF for handwritten signatures and witnesses. Review the template with a Kenyan advocate before use.\n\n## Choose a version

| Version | Use |
| --- | --- |
| [RentLedger Platform](rentledger-platform/README.md) | Multi-user application with authentication, SQLite, role permissions, notifications and Docker deployment. Recommended for ongoing development. |
| [RentLedger Studio](rentledger-studio/README.md) | Local, single-operator prototype. No authentication. |
| [Standalone HTML](RentLedger-Studio.html) | Open directly in a browser for an offline prototype with browser-local storage. |

## Start the platform locally

Install Node.js 24 or newer, then open a terminal in the repository root.

```powershell
cd rentledger-platform
$env:INITIAL_ADMIN_EMAIL = "owner@example.com"
$env:INITIAL_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Initial admin password (12+ characters)' -AsSecureString)).Password
npm start
```

Visit [http://localhost:3000/login](http://localhost:3000/login). The first startup creates the owner account. After setup, remove the bootstrap environment variables and create manager accounts under **Account → Manage team accounts**.

## Try the Windows demo

With Node.js 24 or newer installed, run `rentledger-platform/Start-Login-Preview.cmd` and keep its window open. Visit [http://127.0.0.1:3217/login](http://127.0.0.1:3217/login). Demo credentials are in the [platform guide](rentledger-platform/README.md#windows-live-preview). The demo uses temporary in-memory records.

## Deploy and maintain

Follow the [platform deployment guide](rentledger-platform/README.md#deploy-with-docker-compose) for Docker Compose, HTTPS and environment configuration. The guide also covers roles, backups, restoration, notifications and security limitations.

Run the automated tests from the platform folder.

```sh
npm test
```

## Privacy and security

Keep tenant records, database files, backups and `.env` secrets out of Git. The prototype versions lack authentication and should not be exposed publicly. For production, use HTTPS, encrypted storage, restricted backups and an independent security review. The platform does not currently include MFA.

## Credits

The architectural photograph is from [Unsplash](https://images.unsplash.com/photo-1600585154340-be6161a56a0c) under the [Unsplash License](https://unsplash.com/license).
