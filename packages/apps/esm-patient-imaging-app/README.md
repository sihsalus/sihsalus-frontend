# SIHSALUS medical imaging

The patient imaging app manages DICOM study metadata and procedure requests through
OpenMRS `imaging`. Orthanc stores DICOM files; the SIHSALUS OHIF viewer reads them
through the distribution's authenticated DICOMweb proxy. The app also gives the imaging
service its worklist and the reports of the exams, which do not need Orthanc. It has no
FTP importer and does not implement PACS backup or modality setup.

Read the root [CONTRIBUTING.md](../../../CONTRIBUTING.md) before changing this app.
The SIHSALUS backend implementation is maintained in
[openmrs-module-imaging](https://github.com/sihsalus/openmrs-module-imaging).

## Required services and browser mapping

The route registry declares `imaging`, `webservices.rest` and `fhir2`. The upload
response contract below was inspected in imaging **1.2.8**, source
`f50c540e57820ee5d40e141dc41c04260d4d935c`; a dependency declaration alone does not
prove that the deployed module or PACS provides these capabilities.

An administrator configures each Orthanc connection in the imaging backend:

- `orthancBaseUrl` is the server address reachable from OpenMRS, for example the
  distribution's internal service `http://orthanc:8042`.
- `orthancProxyUrl` is the explicit absolute browser URL. It must use HTTP(S)
  without embedded credentials, query parameters or fragments.
- In the standard SIHSALUS distribution, `orthancProxyUrl` must equal the external
  browser origin plus `/orthanc` for the local OHIF viewer at `/imaging`.

The frontend never substitutes a different PACS for an absent or unmatched public
mapping. OHIF buttons are disabled for configurations that do not map to the
Orthanc served by that viewer. Explorer and Orthanc preview links use the explicit
proxy of the selected study. Local instance preview uses the authenticated
`/openmrs/ws/rest/v1/imaging/previewinstance` API, preserving a different OpenMRS context when configured.

Connection credentials remain on the server. This app does not distribute
Orthanc credentials or perform infrastructure deployment. The backend owns server
configuration; the unused starter greeting configuration has been removed.

## Upload and recovery contract

Only non-empty **`.dcm` files** are accepted, with a maximum of 200 MB per file.
Server and proxy limits may be lower and must be aligned operationally. Selected
files are controlled by the workspace, so successive selections and removals
match exactly what will be sent.

Each file is uploaded sequentially to `POST imaging/instances`, with
`configurationId`, `patient` and multipart `file`. A successful patient upload
must return a `DicomStudyResponse` with a positive study ID, StudyInstanceUID, the
requested patient UUID and the selected configuration ID. An HTTP 200 without
that association is not a confirmed upload.

**ZIP upload is unavailable.** Imaging 1.2.8 can store a ZIP's instances in Orthanc
and then fail to associate them, because its upload implementation expects one
`ParentStudy` object. The frontend rejects archive extensions before sending them; the filename is not proof of DICOM content. Backend
hardening prepared alongside this change is not a deployed artifact; server-side
archive rejection, ownership checks and transport limits require its own release.

If a batch stops, confirmed files and the uncertain file are removed from the
send queue. The message identifies the uncertain file and asks the operator to
check it before selecting it again. Files not yet attempted remain available.
There is no automatic retry or destructive rollback. A successful upload followed
by a failed refresh is reported separately and does not offer the same file for
resubmission. Closing/changing patient aborts pending browser requests and ignores
late callbacks; aborting does not undo a write already accepted by the server.
For the same patient, losing connectivity or changing the session still reconciles
attempted files out of the upload queue before another submission is possible.
Changing the patient discards that queue entirely.

## Patient association and worklists

- Candidate matching scores are decision support, not patient ownership.
  Associations are not written optimistically into shared SWR objects. Each write
  is serialized and confirmed through a fresh candidate read before showing success.
- A study already assigned to another patient must be reviewed and explicitly
  unlinked in the original chart before assignment here. Backend authorization
  and ownership enforcement remain authoritative.
- The newest studies and requests come first, and candidate studies start with the
  best match. Rows keep a stable ID across pages. When a collection shrinks, the
  table moves to an existing page; a new search or filter returns to page one.
- Future procedure dates are allowed. `stepStartDate` uses DICOM DA `yyyyMMdd`,
  `stepStartTime` uses TM `HHmmss`, AET values are at most 16 printable ASCII
  characters, and generated accession numbers fit DICOM SH's 16-character limit.
  Physician and description fields allow at most 64 characters; optional station
  and procedure location fields allow 16. Inputs are rejected rather than truncated.
- A procedure workspace rejects a request belonging to a different patient, which
  the module identifies as `mrsPatientUuid`. These are imaging-module worklists, not OpenMRS encounter/order creation; the
  existing backend patient/request relationship remains the write contract.
- Worklist completion through Orthanc callbacks requires separately configured
  and validated infrastructure. It is not established by saving a frontend request.
  Marking a scheduled exam as performed changes only that step, not its request.
- Imaging 1.2.9 returns the requesting physician in `requestDescription`. Until the
  module returns the requested exam, the table shows `Request <number>` and the
  exam appears in the schedule.
- A study that Orthanc links with differences offers a comparison with its request.
  Only a different patient name or date of birth shows a warning in the table.

Reading studies, series, instances or steps distinguishes loading, empty and error
states. Metadata reads request fresh network data; imaging writes are not queued
for offline replay. User errors are translated and do not expose backend messages.

## Worklist and reports of the imaging service

**Medical Imaging**, in the menu of the home page (`/home/imaging`), lists the imaging
exams that clinicians order in the patient chart. It uses OpenMRS orders and observations:
neither the `imaging` module nor Orthanc takes part.

| List       | Status of the order (`fulfillerStatus`) | What the service does                 |
| ---------- | --------------------------------------- | ------------------------------------- |
| To perform | none or `RECEIVED`                      | mark as performed, report or reject   |
| To report  | `IN_PROGRESS`                           | write the report, return or reject    |
| Finished   | `COMPLETED` or `DECLINED`               | read, print or correct, or return     |

- The two pending lists cover a year and read every page. Finished exams are read only
  when somebody opens that tab, for the chosen period.
- Before any change the app reads the order again, so that two people do not attend the
  same exam.
- A report is one group of observations tied to the order, in its encounter, with the
  concepts `findingsConceptUuid` and `diagnosisConceptUuid`. It is written through `/obs`
  because posting `obs` through the encounter replaces its other observations. A
  correction creates a new version, and the server keeps the previous one.
- The printed sheet has the data of NTS 139-MINSA/2018 (14.2). It leaves the signature
  line to be filled in by hand when the professional has no registration number.

Settings: `imagingOrderTypeUuid`, `findingsConceptUuid`, `diagnosisConceptUuid`,
`medicalRecordIdentifierTypeUuid` and `professionalRegistrationProviderAttributeTypeUuid`.

## Forms

The five workspaces of the patient chart share `imaging-form.scss`: their content scrolls while the
actions stay visible. A new request asks first for the exam, its priority and who
requests it. The server and the request number are under **Technical details**, which
opens when there are several servers or one of those values has an error. The only
configured server is chosen automatically, and a notice says when there is none.

New requests store the DICOM priorities `routine`, `high` or `stat`; earlier requests
with `low` or `medium` keep their label. Codes such as modalities, statuses and
priorities have names in the user's language in `use-imaging-labels.ts`; a code
without a name is shown as received.

Check 320 px and 420 px workspace panels and tablet widths in Spanish and English,
including validation messages, number generation and keyboard access to the footer.
Browser previews use synthetic data and simulated services; they do not validate a
deployed worklist or PACS.

## Permissions

Patient-chart reading requires `app:hoja.clinica.imagenes`; write workspaces and
confirmation modals declare `app:hoja.clinica.imagenes.editar`. The framework
checks these registrations when launching an entry point. Write controls also
require an authenticated editing session and network connectivity. Pending browser
operations are aborted when the user, permissions or connectivity change; already
accepted server writes still require reconciliation. Read-only users can open
images online, and offline viewer controls are disabled. Server-side privileges
are separate and must be assigned and tested for the intended role; without them the
server answers 403 and the tab says that the user cannot see the information:

| Operation                | Backend privilege               |
| ------------------------ | ------------------------------- |
| Read images              | `Task: View Image Data`         |
| Upload                   | `Task: Upload Image Data`       |
| Associate/synchronize    | `Task: Link Image Studies`      |
| Modify                   | `Task: Modify Image Data`       |
| Delete image data        | `Task: Delete Image Data`       |
| Read or edit worklist    | `Task: Edit Worklist`           |
| Receive Orthanc callback | `Task: Receive Orthanc Updates` |

The worklist of the service requires `app:home.imagenes`, and `app:home.imagenes.editar` to
attend and report exams. On the server it needs `Get Orders`, `Get Encounters`,
`Get Observations`, `Get Providers`, `Edit Orders`, `Add Observations` and
`Edit Observations`. Until a role has these privileges, only a superuser sees the page.

## Validation and remaining operational gates

Regression tests have been written for upload acknowledgement/partial failure, queue selections,
failed revalidation, stale callbacks and duplicate writes, sorted request identity,
expanded study configuration, failed-delete recovery, malformed comparison data,
DICOM values, proxy mapping and read-error states. The package scripts are `test`,
`lint`, `typescript` and `build`; relevant repository route/error contracts and
consumer checks apply as documented in CONTRIBUTING.

The earlier functional integration recorded local validation as **NOT RUN** at
the user's request. Subsequent presentation changes record their local tests,
typecheck, lint, build and synthetic browser evidence in the relevant PR. Consult
the checks and evidence for the exact SHA; older results do not validate later changes.
Synthetic DEV/QLTY acceptance remains required before calling this integration
operational.

The [legacy imaging E2E suite](../../../e2e/patient-imaging/README.md) is explicitly
quarantined before authentication/fixture creation. Its unsafe global cleanup is
retired. A target-bound synthetic DICOM journal with verified cleanup must replace
the old fixtures before enabling it. No production or real-patient testing is allowed.

## Studies and worklist presentation

The patient dashboard uses Carbon **Studies** and **Requests** tabs with the
standard line indicator and the number of rows. Studies provides compact ghost
link/upload actions.
Both tabs reuse the patient-chart `EmptyState`, including its heading, illustration
and translated message. Requests uses its standard record action when empty and
one compact ghost action above the populated table, leaving room for its filters
at narrow widths. There is no second instruction banner or duplicate create button.
Read-only/offline empty states omit the write action. Each tab presents its own
loading, error, empty or populated state; only the selected panel is visible. Both data
sources still load independently, and changing patients resets the tab and table
state. Actions retain the existing online/edit-permission requirements.

`ImagingTable` draws studies, series, images, requests and candidate studies. The
main action of each row is visible and the others are in its menu; the details hold
the series or the schedule and the technical identifiers. Collapsible columns move to
the details when the table is narrow, and on a phone the remaining values go below
the name of the row. File restrictions, queue reconciliation, patient association,
permissions and network checks retain their existing contracts.

Validate desktop, tablet and 320/420 px workspaces, long filenames, open server
menus, pending/error states and keyboard access. Local browser checks use only
synthetic fixtures; they do not establish PACS connectivity or deployed upload
behavior.
