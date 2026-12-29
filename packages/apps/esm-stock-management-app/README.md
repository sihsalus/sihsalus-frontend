# OpenMRS ESM Stock Management App

![OpenMRS CI](https://github.com/openmrs/openmrs-esm-stock-management/actions/workflows/node.js.yml/badge.svg)

The OpenMRS ESM Stock Management app records stock items, balances, and movements across locations. It uses the [stock management backend module](https://github.com/openmrs/openmrs-module-stockmanagement).

## Key Features

### Core Operations

- **Stock Management**: Tracks drugs, medical supplies, and commodities across locations
- **Stock Operations**: Supports:
  - Stock receipts from suppliers with batch tracking
  - Stock issues to locations/patients with dispatch management
  - Transfers between locations
  - Stock adjustments with reason codes
  - Returns processing with acknowledgments
  - Requisition management and fulfillment
  - Stock takes for physical inventory reconciliation
  - Disposal operations for expired/poor quality items

### Dashboard & Monitoring

- **Summary**: Batches about to expire (within the days of notice of each item, or 6 months without them) and expired ones still in stock, items that ran out, pending operations, and the disposals of the last 12 months by reason
- **Inventory Visibility**: Stock of each item by place and batch, its movements, and a stock card to print

### Advanced Management

- **Batch Management**: Full batch number tracking with expiry dates and quality control
- **Packaging Units**: Support for multiple units of measure, pack sizes, and dispensing configurations
- **Minimums**: The least there has to be of an item in each place; its stock says where there is less
- **Bulk Operations**: CSV import capabilities for large-scale stock item setup

### Reporting & Analytics

- **Reports**: the 14 reports of the backend module, including:
  - Stock forecasting and trend analysis
  - Movement history and transaction reports
  - Expiry forecasting and disposal tracking
  - Fulfillment analysis (full/partial/none)
  - Most/least moving items analytics
- **Print Capabilities**: Generate stock cards and operation vouchers

### Administration

- **User Management**: Role-based permissions with location-specific access control
- **Source Management**: Supplier/vendor setup with preferred vendor assignments
- **Location Management**: Hierarchical location setup with inheritance rules
- **Workflow Controls**: Each operation can be sent for approval or completed by the person who registers it

### Technical Features

- **Integration**: Uses OpenMRS drug, location, and encounter models
- **Offline Support**: Operates in both online and offline modes
- **Multi-language**: Support for 40+ languages with internationalization
- **Responsive Design**: Desktop, tablet and phone layouts

## Use Cases

- Monitor stock availability at health centers
- Prevent stock-outs by tracking re-order levels
- Manage inbound and outbound inventory for drugs and medical commodities
- Provide real-time stock insights to health workers and supply chain managers

## Requirements

- OpenMRS Platform 2.x or higher
- Admin privileges to install and configure the app

## Installation

1. Install the [stock management backend module](https://github.com/openmrs/openmrs-module-stockmanagement) on your OpenMRS server
2. Add the frontend module to your distribution by following the [O3 configuration, setup and deployment guide](https://openmrs.atlassian.net/wiki/x/YgabAQ)
3. Configure initial settings:
   - Set up locations for stock management
   - Define stock items and sources
   - Configure user roles and permissions

## Configuration

The following configuration options are available for customization:

### Essential Configuration Options

These must be configured to match your OpenMRS concept dictionary. These UUIDs link the stock management system to the appropriate concepts in your OpenMRS installation:

- **`packingUnitsUUID`** - UUID of the concept set containing packaging unit options (e.g., "Box", "Bottle", "Strip"). Used when defining how stock items are packaged for storage and distribution.

- **`dispensingUnitsUUID`** - UUID of the concept set for dispensing units (e.g., "Tablet", "ml", "Capsule"). Used when dispensing stock items to patients or other locations.

- **`stockAdjustmentReasonUUID`** - UUID of the concept set containing reasons for stock adjustments (e.g., "Expired", "Damaged", "Lost", "Found"). Required for tracking why stock levels were manually adjusted.

- **`stockTakeReasonUUID`** - UUID of the concept set for stock take reasons (e.g., "Routine Count", "Audit", "Investigation"). Used during physical inventory reconciliation processes.

- **`stockSourceTypeUUID`** - UUID of the concept set defining types of stock sources (e.g., "Supplier", "Pharmacy", "Ward"). Used to categorize where stock comes from or goes to.

- **`stockItemCategoryUUID`** - UUID of the concept set for categorizing stock items (e.g., "Drug", "Medical Supply", "Laboratory Supply"). Used for organizing and filtering stock items.

```json
{
  "packingUnitsUUID": "bce2b1af-98b1-48a2-98a2-3e4ffb3c79c2",
  "dispensingUnitsUUID": "162402AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  "stockAdjustmentReasonUUID": "3bbfaa44-d5b8-404d-b4c1-2bf49ad8ce25",
  "stockTakeReasonUUID": "47f0825e-8648-47c2-b847-d3197ed6bb72",
  "stockSourceTypeUUID": "2e1e8049-9cbe-4a2d-b1e5-8a91e5d7d97d",
  "stockItemCategoryUUID": "6d24eb6e-b42f-4706-ab2d-ae4472161f6a"
}
```

The SIH Salus content package provisions these concept sets and their controlled members. This only makes the
catalog configuration reproducible: it does not create stock items, batches, suppliers, user location scopes, or
opening balances. Those records must be loaded explicitly from an approved physical inventory. Never seed a
synthetic positive balance in a clinical environment.

### Places, scopes and lists

- Only the locations tagged `Main Store`, `Main Pharmacy` or `Dispensary` keep stock. Without any of them, the summary
  asks to tag one.
- Each person only sees the quantities and registers the operations of the places given to them in **User role
  scopes**, administrators included, and nobody can give a scope to themselves. The backend module answers with empty
  lists to a person without scopes, so the pages explain it.
- What a person may register comes from `/stockmanagement/session`. The list of scopes is only for the roles that
  manage them.
- In the lists of the backend module `startIndex` is the number of the page, starting at 0, and not the position of its
  first row; its `next` links do not take that into account. Build new lists with `useServerList` of
  `src/core/api/server-list.ts` and the shared `ListPage`.

### Display & Behavior Options

- **`useItemCommonNameAsDisplay`** _(default: true)_ - When true, displays the common name of stock items in the UI. When false, displays the drug name instead. Useful for sites that prefer clinical vs. common terminology.

- **`autoPopulateResponsiblePerson`** _(default: true)_ - Proposes the signed-in person as the responsible person of a new stock operation. They can choose somebody else, or type the name of a person without an account.

- **`enablePrintButton`** _(default: true)_ - Controls whether print buttons appear in the stock management interface. Set to false if printing capabilities are not needed or if using custom printing solutions.

- **`printItemCost`** _(default: false)_ - When enabled, includes item costs on printed reports and documents. Enable only if cost information should be visible on printed materials.

- **`printBalanceOnHand`** _(default: false)_ - When enabled, includes current stock balance information on printed reports. Useful for inventory tracking but may not be needed for all report types.

```json
{
  "useItemCommonNameAsDisplay": true,
  "autoPopulateResponsiblePerson": true,
  "enablePrintButton": true,
  "printItemCost": false,
  "printBalanceOnHand": false
}
```

### Organization Branding

Customize the appearance of printed reports and system branding:

- **`logo.src`** - Path or URL to your organization's logo image. Will be displayed on printed reports and system headers.

- **`logo.alt`** _(default: "Logo")_ - Alternative text for the logo image, shown on hover and for accessibility.

- **`logo.name`** - Organization name displayed when the logo image is unavailable or not set.

```json
{
  "logo": {
    "src": "/images/my-organization-logo.png",
    "alt": "My Healthcare Organization Logo",
    "name": "My Healthcare Organization"
  }
}
```

Refer to the [OpenMRS frontend configuration guide](https://openmrs.atlassian.net/wiki/x/nAP-C) for how to apply these settings.

## Documentation

See the [OpenMRS Wiki - Stock Module](https://openmrs.atlassian.net/wiki/x/zg2bAQ).

## License

This app is released under the [MPL 2.0 license with Healthcare Disclaimer](https://openmrs.org/license).

### Form validation compatibility

The [Zod 4 form contract](../../../docs/development/zod-form-validation.md)
applies to the form of a location, the only one that still uses a schema.

The other forms declare their rules next to each field with
`react-hook-form`. Do not validate the identifier of an operation type as an
RFC UUID: the backend module fixes them as `11111111-1111-…` to `99999999-9999-…`,
which `z.string().uuid()` rejects, and that kept every operation from being saved.
A draft follows the same rules as an operation that is sent, because the backend
module does not store an incomplete one.

### Dates of expiration

The backend module sends the expiration of a batch as the first instant of a day
in its own time zone (UTC). Read it with `parseExpiration` and write it with
`formatExpiration` of `src/core/utils/expiration.ts`: read as an instant, it is
the day before in Peru. Send it as `YYYY-MM-DD`.

The dates of a user role scope are days too: send them as `YYYY-MM-DD` and read
them with `parseDay` of `src/core/utils/calendar-day.ts`. The backend module
compares them with its own midnight, so a scope that starts at midnight in Peru
is not valid until the following day.

### Forms

The forms of an item, an operation, a source, a user role scope and a report are built
with the fields, sections and buttons that `@openmrs/esm-patient-common-lib` shares, inside
the `StockForm` of `src/core/components/stock-form`, which also asks before losing what was
typed. Build new forms with them, and choose one of many options with `SearchPicker`, which
looks for them in the server.

### Stock items

The same panel registers an item and says what is known of a registered one. Whoever
may not change items only gets its stock and its movements, without the names of the
patients.

- **Every item has a unit of size 1**, the one it is dispensed in, and the form creates
  it by itself. The backend module takes what is dispensed out of the stock in the
  dispensing package of the item. Without it, 20 tablets of an item that only has boxes
  would take out 20 boxes.
- **The size of a saved package cannot be changed.** The backend module works out every
  balance and every report, also the past ones, with the current size of the package.
  Register another package and remove the old one instead.
- An update of an item must carry all its details: the backend module clears the ones
  that it does not receive. The price, the reorder level and the usual package can only
  be saved after the packages exist.
- When the server refuses a part, what was saved before stays, and saving again only
  sends what is missing.
- **A minimum warns on the screen, in the stock of the item.** It is a stock rule of the
  backend module without a role to alert: the alerts of OpenMRS are not shown anywhere in
  this distribution, and there is no mail server.
- An item that was deleted cannot be registered again with the same drug or concept.
- The stock card goes back from the current stock of a place through its movements, so
  its last balance is always what there is.

### Reports

The backend module names its reports in English. `getReportTexts` of
`src/stock-reports/ReportType.ts` gives the name and the explanation of each one
by its `systemName`. The form only asks for the options that a report declares in
`parameters`. One of them is spelled `Fullfillment` in the backend module, and
that report fails without it.

A report always needs a place. The backend module lists each report only to
whoever has its place in the user role scopes, so nobody would find one without a
place. The form offers the places whose reports the person can see.

### Search of stock items

When no item matches a text, the backend module answers with every item. Ask for
items by text with `fetchStockItems` of `src/stock-items/stock-items.resource.ts`,
which tells both cases apart.

### Bundle loading

The root view, dashboard screens and transaction print previews use OpenMRS
`getAsyncLifecycle` so their implementation loads when the corresponding lifecycle
is requested. Keep navigation links lightweight and preserve the exports referenced
by `src/routes.json`; adding eager screen imports to `src/index.ts` makes their
dependencies part of the initial module load again.

Validate changes with the workspace lint, TypeScript, test and production build
scripts. Compare production entrypoint sizes using Rspack JSON stats with the same
dependency installation, and check that emitted assets remain below the configured
warning threshold. A smaller initial entrypoint does not measure end-to-end page
latency: opening a screen still loads its required chunks.
