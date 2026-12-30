# openmrs-esm-laboratory-app

An O3 frontend module for managing laboratory requests and queues.

For more information, please refer to the [O3 Frontend Documentation](https://o3-docs.openmrs.org/).

## Dashboard

![Laboratory dashboard](assets/screenshots/labs_general_dashboard.png)

## Worklist dates and pending orders

The dashboard opens with the orders of today: those requested today and those scheduled for today.
Orders that were due during the previous 30 days and that nobody has completed, declined or marked
as an exception are listed after them, with a "Since" tag, because a sample ordered in the evening is
usually taken the next morning. The checkbox above the table leaves them out. Dates that ended before
today are a query about the past and show exactly the chosen days.

- A list is read completely, in pages of 500 orders. `webservices.rest.maxResultsAbsolute` must allow
  that size (`sihsalus-content` sets 1000); with a lower value OpenMRS rejects the request and the
  table shows its error state, never a partial list.
- New, in-progress and pending-review lists refresh every minute without notifications. A screen left
  open moves to the new day at midnight.
- The tiles show a dash instead of a number while a count is unknown. A zero always means that the
  server confirmed that there are no orders.
- OpenMRS does not store when an order was completed, so the completed list and its report use the
  date on which the test was requested.

## Adding results

Lab technicians can enter test results by expanding an in-progress order and clicking "Add lab results". This opens a workspace where results can be recorded for each test.

![Adding lab results](assets/screenshots/labs_enter_results.png)

## Editing and printing saved results

The completed-orders menu opens registered `edit-lab-results-modal` and
`print-lab-results-modal` destinations. Amendment from the order detail uses the
same edit selector. Editing requires `app:home.laboratorio.editar`; printing
requires `app:home.laboratorio`. Backend authorization remains authoritative.

Editing selects one completed or pending-review order, rereads its persisted
order, encounter and result, and opens the existing v2
`lab-app-test-results-form-workspace` with that patient's encounter and visit.
Missing, ambiguous or mismatched results block opening. The shared form retains
its observation-revision and one-panel-result-per-save rules. A result pending
order completion stays read-only until that completion succeeds.

Printing rereads only the selected completed orders for one patient, independent
of patient-chart context. Every selected order must have exactly one active root
result with matching patient, encounter, order and concept. Nested active panel
members preserve their recorded values and comments; zero is a result. Missing
results, read failures and inconsistent associations block the entire report.
The preview has no write operations and does not print supplemental PDFs or an
unselected patient's history. It does not assert clinical approval.

The sheet has the minimum data of a laboratory report in NTS 139-MINSA/2018
(13.2): patient, age, sex, medical record number, service, results, date and
time of issue, and the name, signature, seal and registration number of the
professional. The date comes from the server, not from the computer that prints.
The name and the registration number come from the provider profile of whoever
prints; without a recorded number both are left to be filled in by hand. The bed
is not printed because the order does not carry it. After saving a result, the
confirmation offers to print it.

Reads use OpenMRS REST `order`, `encounter` and `obs` resources. The `full`
observation representation supplies nested members and, on Core 2.7+, the saved
observation reference range. Only saved ranges are printed; a missing range is
shown as a dash, never replaced by a current catalog range. "High" and "Low"
compare the value with that saved range. Units are explicitly identified as
coming from the test catalog. No content migration is required.

These verification reads request `cache: no-store`; the matching frontend
worker requires a current server response. A downloaded offline snapshot cannot
authorize an amendment or establish the current report. Network failures leave
the existing blocking error state visible. Activate the matching worker and
refresh existing tabs when releasing this change.

Before rollout, validate in coordinated DEV/QLTY with synthetic patients and
minimum laboratory roles: single tests, panels, zero/coded/text results,
reopening after correction, failures/retries, denied access, patient isolation,
and browser print preview on desktop/tablet. Local component tests do not replace
that authenticated clinical smoke test. Follow the laboratory E2E README's
recovery-journal restriction before enabling any remote browser CI.

## Supplemental PDF documents

Every persisted laboratory order renders `lab-order-pdf-attachments-slot` directly, so existing PDFs remain readable
in every order state. The completed structured-result consumer passes `hideSupplementalPdf` to its shared detail
component only to prevent a duplicate slot. PDFs are supplementary documents only. Uploading one must not enter
structured results, complete or approve the order, or replace an existing document. Upload is available only while
the order is `IN_PROGRESS`.

## Customizing tab panels and summary tiles

Implementers can add or remove laboratory tab panels and summary tiles via extension configuration in the [routes.json](https://github.com/openmrs/openmrs-esm-laboratory-app/blob/main/src/routes.json) file.

## Configuration

The module supports the following configuration options:

| Property                                  | Type            | Default                                           | Description                                                                                                            |
| ----------------------------------------- | --------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `laboratoryOrderTypeUuid`                 | `string`        | `52a447d3-a64a-11e3-9aeb-50e549534c5e`            | UUID for the laboratory order type                                                                                     |
| `labTableColumns`                         | `Array<string>` | `['name', 'age', 'sex', 'totalOrders', 'action']` | Columns to display in the lab table. Allowed values: `name`, `age`, `dob`, `sex`, `totalOrders`, `action`, `patientId` |
| `patientIdIdentifierTypeUuid`             | `UUID`          | `05a29f94-c0ed-11e2-94be-8c13b969e334`            | Identifier type of the medical record number, for the printed report and the `patientId` column            |
| `professionalRegistrationProviderAttributeTypeUuid` | `UUID` | `0da4d3db-4385-40de-a4b0-fd8d89c4ec10` | Provider attribute type with the registration number printed on the report |
| `enableReviewingLabResultsBeforeApproval` | `boolean`       | `false`                                           | When enabled, lab results are submitted for review before being approved and finalized                                 |
| `enableRealtimeLabResultNotifications`    | `boolean`       | `false`                                           | Refresh the dashboard for new laboratory orders and completed results after the compatible OMOD is validated           |

## Realtime laboratory notifications

Realtime delivery is fail-safe off by default. When `enableRealtimeLabResultNotifications` is explicitly enabled, the dashboard subscribes to the authenticated
`laboratory` SSE topic provided by `sihsalusnotifications` OMOD 1.2.0 or newer.
`LAB_ORDER_CREATED` and `LAB_RESULT_READY` events invalidate the existing laboratory-order queries
and show generic in-app notices. Each event contains only an order UUID; the browser retrieves
authoritative data through the normal OpenMRS REST API and never receives test names, result values,
or patient demographics in the notification.

The laboratory workflow remains usable if realtime delivery is interrupted because SSE is only a
refresh hint. Deploy and validate the compatible notifications OMOD before enabling the flag;
deployments without it keep the default disabled to avoid unnecessary reconnect attempts.

Delivery is restricted to events whose encounter location and the user's current OpenMRS session
location resolve to the same nearest ancestor tagged `Facility Location`. Standard SSE
`Last-Event-ID` replay recovers short network interruptions. If the backend no longer recognizes
the cursor, the dashboard silently refetches the authoritative worklist without showing a duplicate
notice. The frontend does not persist order UUIDs or notification history in browser storage.

On every SSE `open`, including the first connection and bounded reconnects, the dashboard
silently refetches its authoritative worklist. This closes the initial subscription gap and
reconciles the displayed state even when an individual refresh signal was missed. It does not
turn ephemeral notifications into guaranteed delivery. Native `EventSource` retains ownership
of reconnection and `Last-Event-ID`; the frontend adds no retry timers or persistent history.
With the OMOD's default 25-second streams and 3-second retry interval, this adds roughly two
worklist refreshes per minute per open dashboard. Event IDs remain deduplicated across these
reconnects, and an empty ID or mismatched, null, or malformed envelope is ignored.

A transport error is not presented as successful delivery. Terminal failures such as an expired
session remain subject to normal OpenMRS authentication and worklist error handling; no custom
retry loop bypasses them. Unmounting or disabling realtime removes all listeners and closes the
connection. The feature flag remains disabled by default.

Validation: run this package's notification-hook and dashboard tests, then verify authenticated
initial delivery, reconnection, session expiry, and role/facility isolation with synthetic accounts
in coordinated DEV/QLTY before enabling the flag. Mocked transport tests do not establish the
state of a deployed backend. The quarantined `clinical-recovery` suite remains blocked until its
fixture and cleanup requirements are met; this frontend change does not bypass that gate.

## Getting Started

```sh
# Clone the repository
git clone git@github.com:openmrs/openmrs-esm-laboratory-app.git

# Install dependencies
yarn

# Run the dev server
yarn start

# Or start on a specified port, e.g. 5000
yarn start --port 5000
```

Once it is running, a browser window should open with O3 running. Log in and then navigate to `/openmrs/spa/home/laboratory`.

## Running tests

```sh
yarn test
```

## Presentación de la bandeja

Los filtros se distribuyen en filas según el ancho disponible del contenedor,
incluido el espacio que dejan las barras laterales. La barra crece con su
contenido; la búsqueda y la descarga del reporte quedan en una fila propia que
puede envolverse. Solo la tabla tiene desplazamiento horizontal. El estado
vacío conserva el patrón de texto centrado sobre un Tile.

Validar filtros y búsqueda a anchos reducidos y con los estilos globales del
framework cargados; no deben solaparse entre sí ni con las filas de resultados.

### Realtime refresh behavior

Realtime events are grouped over a one-second window. Only one worklist
refresh runs at a time; events received during that request schedule a subsequent
refresh. Resync signals refresh silently. A burst produces one generic notice
without patient information after a successful refresh. Unmount clears pending
refreshes.

SWR revalidates existing laboratory queries without clearing their cached rows.
The initial load still uses the loading state; background updates retain the
current table. A failed refresh retains cached data and does not announce success.
This does not replace backend persistence or guarantee delivery while disconnected.
The dashboard regression covers bursts, slow requests, failures and unmount;
the resource regression uses a real SWR cache and a deferred response.

### Laboratory result inbox adapter

`laboratory-result-notification` contributes the detail view for backend type
`laboratory-result-ready` to `notification-inbox-detail-slot`. The common header
provides the notification, authenticated session cache identity, acknowledgement
callback and back action through the framework's `NotificationDetailState`.

The adapter requires `app:hoja.clinica.ordenes`, `Get Orders`, `Get Patients` and
`Get Observations`. It checks its type/context, fetches the exact order using
no-store, verifies patient identity and completed/non-voided status, and reuses
`completed-lab-order-results-slot`. Failed order loads, mismatched patients/status or a missing viewer registration
block acknowledgement. The existing child viewer owns its result-loading states;
notification acknowledgement does not certify that result values were reviewed. The backend rechecks the domain resource and current
permissions when marking read. This marks only the notification as read; it never
records clinical review, approval or signature.

The generic inbox flag belongs to primary-navigation. It stays disabled until the
matching OMOD and coordinated synthetic clinical smoke are validated. The adapter
covers newly completed laboratory orders only, with no amendment or historical
backfill. Domain tests cover failed reads/acknowledgements, mismatched patients,
missing viewer and denied sessions; a deployed completion-to-inbox test remains
pending.
