# RentLedger Studio

## Deployable platform

The full multi-user application is in [`rentledger-platform/`](rentledger-platform/README.md). It includes authentication, role permissions, SQLite records, notification sounds, backups and Docker deployment configuration. Follow its README to deploy.

A local apartment rental management workspace with architectural styling, tenant records, leases, rent ledgers, payments, expenses and maintenance.

## Preview

Open `RentLedger-Studio.html` in a current desktop browser. Records are stored locally in the browser. Use Settings to export backups and replace the sample data.

## Source

The `rentledger-studio/` folder contains the Node.js server and source files. Run `npm start` in that folder, then visit `http://localhost:3000`. No third-party packages are required.

Run `node build-standalone.js` in that folder to rebuild the standalone HTML in the parent directory.

## Privacy

This is a local single-operator prototype. It has no authentication or encryption at rest. Do not commit real tenant records or expose the server publicly. The sample records are fictional. The illustrative architectural photo is from Unsplash under its license; see `rentledger-studio/README.md` for credit.
