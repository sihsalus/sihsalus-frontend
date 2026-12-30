# esm-patient-vitals-app

The vitals widget provides tabular and chart-based overviews, a form for
recording vitals and biometrics, and a header with the most recent values.

## Weight in visit forms

The `weight-tile` extension requires `Get Observations`. This keeps visit
forms available to users who cannot read patient measurements and avoids
fetching biometrics for those sessions.

## Header reference ranges

The normal-range tooltip uses the same patient-specific range resolver as the
header's value interpretation. If the patient-specific response has no range
for a concept, or is unavailable, both retain the existing ConceptNumeric
fallback. A normal interval with a missing bound is displayed as unavailable.
This keeps the explanation consistent with the displayed flag; it does not
introduce clinical thresholds or approve the ranges supplied by the backend.

## Header age of the vital signs

During an active visit, the header shows a red tag when the latest record is at
least `vitalsOverdueThresholdHours` old (12 by default). Its text counts only
the time that has already passed: "less than 1 hour", then whole hours up to 24,
then whole days, "over one week" from day 7 and "out of date" from day 15. It
never rounds up, so 13 hours is not shown as 1 day; 47 hours is still 1 day. The
exact date and time of the record are next to the tag.

## Clinical write contract

- When launched from a queue with `expectedVisitUuid`, the form requires that
  exact active visit before queueing or submitting measurements. If it changes,
  the form stays open with its values and does not report a successful save.
- After a confirmed save, an async `onVitalsSaved` handler that already reported
  the outcome can return `{ feedbackHandled: true }` to suppress the generic
  success message. Other callers keep the default feedback. Local queueing,
  callback failures and failures to close or refresh retain their warnings.

- A new record requires an active visit, its verified location, a configured
  encounter type, and at least one measurement. A note alone is not a record.
- Every custom-form submission receives a client-generated encounter UUID and
  provisional local measurement datetime before it can leave the browser.
  After queueing, an online submission uses a fresh network-only visit read and
  its HTTP `Date` header to atomically canonicalize only that datetime before
  the first POST. A missing or contradictory authority leaves the item queued
  and unattempted.
- New chart records use encounter type `20d4a603-8472-484c-b2bf-b45bdecf6b4f`
  and provider role `bebe2266-abbb-4f3c-b28b-a5b47406fff5`, provisioned by the
  [content contract](https://github.com/sihsalus/sihsalus-content/blob/main/docs/contracts/chart-vitals-encounter-contract.md).
  A session provider and a configured role are required before queueing a new
  record. The `emergency-triage` profile uses its separate configured role
  `bd16c32b-6784-45e6-9504-df1cfe0b62e5`; callers may pass explicit encounter
  type and role overrides. The visit location always wins over the
  login location unless a workspace supplies an explicit clinical override.
- The `emergency-triage` caller must supply its configured `expectedVisitTypeUuid`
  and `locationUuid`. Before queueing, the active visit must match that type and
  UPSS; missing context, an ambulatory visit, or another UPSS blocks submission
  with an actionable error. Both emergency launchers supply these values from
  the emergency app configuration; the shared form has no duplicate UUID defaults.
- A fresh network-only patient read blocks writes for a deceased patient.
  Synchronization repeats that guard and receives the queue cancellation
  signal.
- Values outside configured clinical ranges remain recordable after explicit
  confirmation; failure to load ranges is visible and never silently presented
  as validated.
- For patients under five, the custom form shows a temporary WHO
  weight-for-age +3 SD data-quality warning for extreme weights. It asks the
  user to verify the unit, decimal point, and measurement without diagnosing
  overweight or blocking a verified value.

## Offline contract

The custom vitals form is queue-first. Pressing **Save and close** writes an
encounter intent with a provisional local datetime to the authenticated user's
IndexedDB queue before any REST request. The queue row contains a stable UUID,
visit dependency, observations, provider attribution, and monotonic
attempt/completion checkpoints. Online, a fresh network-only visit read must
confirm the visit identity and bounds and provide an HTTP `Date`; only the
datetime may then be replaced atomically before the first attempt. If that
authority is missing or contradictory, the original item remains queued and no
encounter POST is sent.

When the backend is reachable, the same queued intent is attempted immediately.
An exact response removes it. An unavailable or ambiguous response leaves the
same UUID pending and tells the user that the values are stored only on that
device and are not yet part of the clinical record. A later synchronization:

1. waits for any queued visit;
2. revalidates that the patient is alive using a fresh network-only request;
3. reads the stable encounter UUID without cache fallback;
4. validates an unattempted offline capture against a fresh visit read and
   server HTTP `Date`, preserving its exact original datetime rather than
   redating it to the reconnection time;
5. accepts an existing encounter only when patient, type, location, visit,
   datetime, observations, and providers match exactly; and
6. never blindly replays an attempted write whose outcome remains ambiguous.

Transient concept/reference-range revalidation no longer replaces an already
interactive form with a skeleton, so entered values remain mounted during a
backend outage. This is not autosave: values entered before **Save and close**
remain in component memory and can still be lost if the tab or browser itself
is closed or reloaded.

Post-save callbacks, including triage queue routing, run only after the
encounter is confirmed on the server. A triage saved only on the device stays
in its current queue; after synchronization, refresh the queue and use
**Enviar a atención**. This avoids presenting a locally queued measurement as a
completed server-side triage.

Offline clinical data remains scoped to one authenticated queue owner but is
stored in the browser profile. Use one managed OS/browser profile per clinical
user, do not switch accounts with pending actions, and do not clear site data
to hide a failed item.

## Known limits

- Historical observations remain readable by concept, including encounters
  using the mixed `Triaje` type and `Unknown` role. Existing queued intents retain
  their original type and provider attribution; changing defaults does not
  rewrite history or pending clinical payloads.
- Appointment outpatient triage still uses its historical encounter type through
  a workspace override. Its classification, location and role contract needs a
  separate domain decision; it must not be remapped to emergency triage merely
  because it shares the measurement component.
- The existing automated offline-laptop gate does not yet exercise vitals or
  triage; coordinated DEV/QLTY validation must use a synthetic patient.
- An ambiguous attempted write that cannot be matched exactly requires manual
  reconciliation; deleting its queue row is not reconciliation.
- A device that captured vitals offline with an incorrect clock cannot be
  silently corrected later. If the original datetime falls outside the fresh
  server/visit bounds, the item remains queued and requires reconciliation.
- Editing, voiding, retrospective measurement time entry, and durable autosave
  before submission are separate clinical workflows.
- The Form Engine path keeps its own `patient-form` offline contract; the
  queue-first contract above describes the custom vitals form used when
  `vitals.useFormEngine=false`.
- Pediatric reference ranges still need to be regularized in
  `sihsalus-content`; that coordinated follow-up is tracked in
  `docs/clinical/vitals-triage-encounter-contracts.md`.

The vitals package explicitly declares its existing `react-to-print` v3 consumer, so isolated installs can render
and test the overview without depending on another app to supply that module.
