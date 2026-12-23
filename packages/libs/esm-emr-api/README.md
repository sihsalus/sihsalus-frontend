# openmrs-esm-emr-api

openmrs-esm-emr-api exports functions that reflect shared EMR concerns. Things here are separated out from emr-api
to remove circular dependencies within the framewok.

See the [Retrieving and posting data](https://o3-docs.openmrs.org/docs/recipes/retrieve-and-post-data)
page of the Developer Documentation.

Attachment creation accepts an optional `AbortSignal`. Long-running or session-bound flows must pass their active
signal so logout, account change, navigation, or explicit cancellation can stop the upload request.

Callers that associate a document with a clinical record may also pass an `AttachmentUploadContext` containing a
persisted encounter UUID plus a deterministic form-field namespace and path. The patient UUID, encounter UUID, and
form-field metadata must be validated by the owning workflow; omitting the context preserves the existing
patient-level attachment behavior.

Location and visit-type observables import operators from the public
`rxjs/operators` entry point, compatible with the monorepo's RxJS 7 runtime.

Offline registration reads expose FHIR R4 Patient resources to the chart and the
offline patient list. Registrations queued by older clients can omit the
resource type or use OpenMRS administrative gender codes. The reader converts
the display data in memory and leaves the queued synchronization payload intact.
