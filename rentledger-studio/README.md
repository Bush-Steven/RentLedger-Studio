# RentLedger Studio

A local apartment management workspace with a floating navigation bar, architectural backdrop, property cards and live rental statistics.

## Open the app

Open the accompanying RentLedger-Studio.html in a current desktop browser. No installation is needed. The app stores records in browser local storage. Keep the same browser and file location. Export backups regularly from Settings.

The initial data is fictional and uses KES. Select the circular photo on the navigation rail to open Settings. Clear the sample records, set your property name and currency, and choose a property photograph. The search button finds pages and records. The feature card arrows cycle through workspace sections.

To bring over records from the earlier RentLedger, export a backup there and restore it in Settings here. Restoring replaces the current records.

## Rental workflows

Add units and tenants, create linked leases, and record rent or deposit receipts. Finance opens the rent ledger, payments and expenses. Analytics is available from the overview. Maintenance, activity history and printable lease statements remain available.

New tenant profiles require a name, phone, address and emergency contact name and phone. The form also records contact preference, ID type and verification status, an optional ID number, emergency contact relationship, occupation, employer and notes. Existing profiles remain editable without filling the new fields.

Rent is charged in full for each calendar month touched by a non-pending lease. Editing rent recalculates historical charges. Payments are allocated to their selected billing month. Deposit receipts and refunds are excluded from operating cash flow.

## Source and local server

Run npm start in the source directory with a current Node.js installation, then open http://localhost:3000. The server saves records in data.json. The server workspace and standalone browser workspace are independent. Use backup export and restore to transfer records.

Run node build-standalone.js to rebuild the standalone HTML from the example data and source.

## Deployment limits

This is a local single-operator prototype. It has no authentication, role permissions, encryption at rest, automatic backups or live payment integrations. Keep backups secure and do not expose the server publicly.

Only collect ID numbers and employment details when needed. Browser storage and exported backups are unencrypted.

## Photo credit

The sample architectural photograph is from Unsplash. Source https://images.unsplash.com/photo-1600585154340-be6161a56a0c and license https://unsplash.com/license. The photo is illustrative and does not depict your property.
