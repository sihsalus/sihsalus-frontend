# esm-patient-attachments-app

The attachments widget. It shows a gallery of attachments uploaded for the patient as well as a file uploader for uploading new attachments.

## Required upload allowlist

Before enabling uploads, configure the OpenMRS global property
`attachments.allowedFileExtensions` with a non-empty, comma-separated
allowlist, for example:

```text
pdf,jpg,jpeg,png
```

Generic attachment flows deliberately disable file and camera uploads when this
property is missing, empty, unavailable, or contains no valid extensions.
Values are normalized to lowercase alphanumeric extensions; wildcards and
malformed values are rejected. Camera capture requires `jpg`, `jpeg` or `png` in
the allowlist, and the browser only opens the camera over HTTPS. When the camera
is not available, the same tab offers the device's own camera or gallery.
A workflow can explicitly opt in to a scoped allowlist to avoid a duplicate
frontend configuration request. Existing callers continue to intersect their
requested types with the configured allowlist. Neither mode replaces backend
validation or configuration.

This browser-side check is defense in depth. The attachments backend remains
responsible for enforcing the same allowlist and validating the uploaded
content rather than trusting the filename or browser MIME type. PDFs open in
their own browser tab, without access to this page and with no referrer
information, because browsers do not render a PDF inside a sandboxed iframe.

## Selecting and uploading files

The chart uploader accepts several files in one selection, including three or
more images. The complete selection is validated and read before review opens,
and review preserves selection order. If any file is unsupported, empty,
oversized, or unreadable, the message names it and no part of that selection
proceeds to review. The user can correct the selection and try again; no upload
has started at that point. Single-file consumers, including supplemental
laboratory PDFs and patient photos, reject multiple files even when supplied
through drag and drop.

Photos are drawn again before review: large ones are reduced so the server does
not have to, and all of them are turned upright, because the server drops the
orientation that phones write in the file. PDFs are never modified.

Review allows removing one file without losing the others. Cancelling, closing,
or pressing Escape asks before discarding what was selected.

After the user reviews each file, each upload is attempted once per batch.
Pending, successful, and failed files remain distinguishable, and a failed file
says why. "Try again" is offered only for the answers in which the server did
not store the file; when the outcome is unknown, close the window and check the
attachment list before sending the file again. The attachment list is refreshed
when at least one file was saved.
Closing the generic uploader does not cancel an in-flight request. The existing
laboratory PDF consumer also prevents closing during its in-flight request.
Background notifications omit filenames when an upload completes after the
user has moved away from the patient context.

Regression coverage includes out-of-order reads of three images, validation and
read failures, single-file restrictions, review order, removing and discarding
files, camera errors, callback rerenders/StrictMode, partial upload failure, and
retries by HTTP status. Before clinical rollout,
validate selecting, reviewing, saving, and reloading at least three synthetic
images in coordinated DEV/QLTY, plus the restricted single-PDF workflow and a
failed upload; confirm the deployed build and synthetic fixture cleanup.

## Supplemental PDFs for laboratory orders

The `lab-order-pdf-attachments-slot` shows additive PDF documents associated with one persisted laboratory order.
Each upload is linked to the order encounter and stored with namespace `sihsalus-laboratory` and path
`sihsalus-laboratory-order-<orderUuid>-supplemental-pdf`. Reads verify the encounter patient, filter both metadata
values exactly, and reject non-PDF attachment payloads. The component never records a structured result, changes an
order fulfiller status, approves a result, or offers delete/replace actions.

Online reading is available in patient orders and laboratory workflows. The extension declares `online: true` and
`offline: false`, so the route does not mount in offline mode. Uploading is limited to one PDF of at most 5 MiB per
operation and is exposed only while the order is `IN_PROGRESS`. The UI also requires the laboratory
edit application privilege plus `Create Attachments` and `Add Observations`; reads require `View Attachments`.

The runtime feature flag `enableLabOrderPdfAttachments` defaults to `false`. Do not enable it in deployment
configuration until the compatible backend and role contract have been rolled out together.

### Backend compatibility requirement

The declared backend dependency is `attachments >=4.0.0 <5.0.0`, which is what the always-mounted surfaces of this
module need: the chart attachments dashboard, the patient photo widget, and reading supplemental laboratory PDFs all
work on a stock upstream Attachments 4.x.

**Uploading** a supplemental laboratory PDF is the only part that needs the SIH Salus release
`>=4.0.1-sihsalus.1 <5.0.0`, because it posts `formFieldNamespace` and `formFieldPath` alongside the attachment and
upstream 4.0.0 ignores them. That path is gated by the `enableLabOrderPdfAttachments` runtime flag, which defaults to
`false`; if it is enabled against an upstream backend the upload fails with a visible error while reads keep working.

The requirement is deliberately not expressed as a hard `backendDependencies` range. Doing so reported the entire
module as version-incompatible on any upstream 4.0.0 deployment — a permanent false alarm in Implementer Tools for a
feature that ships disabled. Configure `pdf` in `attachments.allowedFileExtensions` and validate the complete workflow
contract in a coordinated non-production environment before enabling the feature.
