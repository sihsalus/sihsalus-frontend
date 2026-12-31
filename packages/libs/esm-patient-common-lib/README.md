# esm-patient-common-lib

This is a library of components and utilities shared across widgets in the patient chart. These include:

- Custom components for card headers, home page numbers (`MetricTile`), error and empty states and pagination.
- Custom hooks for managing workspaces, concept metadata and pagination.

## Shared module loading

Internal files must import other library files by relative path, never through
`@openmrs/esm-patient-common-lib`. Its public entry is a Module Federation
singleton: an internal self-import can make its provider recursively load itself
on a cold first login. The tooling regression checks this boundary; validate the
assembled SPA with a fresh browser context when changing shared imports.

## Complete REST lists

Use `fetchAllRestResults` for a UUID-based search starting at the first page.
Existing order lists can keep using `fetchAllOrders`. In the distribution's
`webservices.rest 3.6.0-sihsalus.1`, `BasePageableResult` may omit restricted
rows while `RequestContext` advances by the page limit. A short page with a
`next` link can therefore have more results. Only the validated `startIndex`
is taken from that link. A fully filtered page with a next link requires an
explicit advancing offset. The resource and filters always come from the caller.

Without an explicit offset, advance by the number of rows received when a
link indicates more results or the requested page is full. Collect one row
per UUID and reject the search on failed or malformed pages, invalid offsets
or stalled pagination. Consumers must distinguish an error from an empty list.
`fetchAllRestResultsWithHeaders` also returns the final page's headers so
appointment checkout can keep using server time.

`fetchFacilityActiveVisits` reads the selected location and its non-retired
`Visit Location` descendants through the four parent levels requested. It
queries up to four exact locations concurrently, deduplicates visits by UUID
and returns only after every location succeeds. Active visit checks request
`cache: 'no-store'` on every page, including the location search. This prevents
the offline worker from supplying a previous download after a network failure.
Order searches retain their existing cache behavior.

## Lists and forms of the administration pages

Build a page that is a list, or a form that is saved at once, with these pieces instead of
writing its table, filters, fields and buttons again:

- `ListPage` shows a list with its search, filters, actions, pages and opened rows, and says
  that it is loading, empty, without matches or not available. `useLocalPages` pages a list
  that is already whole; when the server pages it, use `useListPagination`.
- `ListFilter` and `ListDateFilter` are its filters, and `matchesSearch` finds a text without
  minding accents, capitals or the order of its words.
- `FormLayout` keeps the buttons of a form and the reason why it was refused in sight.
  `FormSection`, `FieldGrid` and the fields (`TextField`, `SelectField`, `DateField`…) work
  with React Hook Form: the first invalid field gets the focus and says what is missing.
- `InlineNotice` is a notice that stays in the page and never takes the focus.
- `FormPanel` is the workspace around a form: it waits for its data, says that somebody else
  deleted the record, and asks before losing what was typed.
- `RemovalSection` is the button at the end of a form that deletes its record. Each application
  registers `RemovalModal` in its own routes and gives its name in `modal`; with `asksReason`
  the dialog demands the reason that the server keeps.
- `SearchPicker` with `usePickerSearch` finds one record on the server by typing part of its
  name, and `parseDecimal` reads an amount typed with a comma or a point.

The texts that are the same everywhere (Cualquiera, Limpiar filtros, Seleccione una opción…)
are core translations of `@openmrs/esm-translations`; each application only brings its own.

`FormLayout` does not bring a `Layer`: the workspaces and dialogs of the current version are
white. Add one in the former workspaces, which are gray on tablets and phones.

## Antecedents

`useLatestValidEncounter` requests one descending encounter when no form filter
is needed or when REST can filter by a canonical form UUID. A form name can span
versions, so this case uses `useOpenmrsFetchAll` and only selects a match after
all pages have loaded. Partial or failed histories never authorize a new record.
The two query shapes have separate cache keys; changing patient immediately hides
the previous history. Refresh also follows any new pages introduced by a save.
The observation representation includes `formFieldNamespace` and `formFieldPath`
so consumers can distinguish fields that share a concept without assigning an
unidentified historical value to a guessed clinical location.

`useFilteredEncounter` applies the same native pagination contract to grouped
observation tables: UUID-filtered queries request the latest record, while form
names are resolved only after every page loads. Invalid or failed pages remain
errors; changing patient hides the previous data and refresh traverses the whole
history again. Callers must retain the returned encounter UUID when editing.

`getObservationAnswer` gives the text of a recorded answer and
`getObservationQuestion` its question. The server writes the dates and times of
`display` in its own time zone (UTC), so a delivery at 23:10 in Lima reads 04:10
of the next day there. Do not cut `display` by hand: request `display`, `value`
and `concept:(uuid,display)` and use these functions.

`ConditionConceptSetForm` owns the concept-set form used by CRED and Maternal Health. App adapters supply their privilege guard, translation namespace and configured concept set; the form, fields, validation and styles have one implementation. Patient identity, historical dates, author attribution and uncertain-write protection remain shared.

`src/antecedents/_condition-form.scss` supplies the shared workspace layout for
Conditions and the concept-set form. The form body scrolls while
actions remain visible, with compact field spacing and width-aware option grids.
The app forms retain their fields, clinical filters, lifecycle and permissions.
The local browser regression in `styles.browser.spec.js` checks both shared layouts
at 320, 420 and 768 pixels; authenticated clinical acceptance remains in QLTY.

`src/antecedents` owns the Condition data model, complete-history reader and write
payloads used by Conditions and the concept-set form. Each view
retains its clinical filters and permissions. Keep transformations and persistence
rules here instead of copying a resource implementation into another app.

`Condition.source` retains the full OpenMRS REST record. Both reads and writes use
this API: the configured FHIR2 translator collapses several clinical statuses and
its recorder lookup requires unrelated user-administration access. Edits require
the original source and verify its UUID and patient against a fresh read. Only
changed clinical fields are submitted. Core's ConditionService retains the previous
revision and creates a successor attributed to the authenticated editor; it does
not overwrite the original revision's author or registration date.

Coded conditions carry a concept UUID; native narratives use `condition.nonCoded`.
Neither a CIE-10 mapping nor a question/text concept substitutes for that UUID.
Unknown or partial data is never interpreted as a negative antecedent. Unchanged
dates retain their precision and timezone; this form allows correcting an existing
date but requires a replacement instead of erasing it.

The paginated fetcher commits one complete history to SWR and makes refresh await
every page, including pages introduced by a write. Explicit refresh requests use
one unique URL nonce per traversal, `no-store` and the existing offline strategy
contract to require network data on every page. An old offline snapshot cannot
confirm that a write is visible. A refresh failure preserves the last complete
snapshot and remains distinct from a confirmed write; the UI must never retry the
write solely because refreshing failed.

See [the data contract](../../../docs/clinical/antecedents-data-contract.md) for
content/backend evidence and the clinical acceptance requirements.

## Diagnoses

`src/diagnoses` is what visit notes and the emergency attention share about diagnoses.

- `fetchDiagnosisConceptsByName` searches the CIE-10 catalog by name or by code, and the diagnosis with that
  exact code goes first.
- `getCie10MappedCode` reads the code from a mapping or from the SHORT name of the concept, where the MINSA
  catalog has it. A display text that looks like a code is not one.
- OpenMRS only stores whether a diagnosis is confirmed. The type that MINSA uses (presumptive, definitive or
  repeated) goes in an observation linked to its diagnosis by `formFieldPath`: write it with `buildTipoDxObs`
  and read it with `parseTipoDxObs`. The visit summary depends on that path.

## Order basket preparation and signing

Each mounted basket consumer may register a preparation callback for its order
group. Signing uses the current callback of the latest mounted owner for the
target patient, falling back to a mounted unscoped owner. Callback updates do
not replace the shared dispatcher or trigger competing store updates. An owner
is removed on unmount; no active owner means signing must be blocked. Clinical
callbacks must therefore remain available through the basket panel, not only
through a form that closes before signing.

For an existing encounter, all order payloads are prepared before the first
POST. A missing or rejecting preparer returns every unsent draft through the
error list so callers retain the entire basket and display safe review guidance.
That guidance reuses Patient Orders' translated `orderSubmissionFailedItemMessage`.
After successful preflight, per-order backend failures retain the existing
partial-success behavior. New-encounter signing still prepares the complete
embedded order list before submitting the encounter. Regression coverage must
include callback changes and unmounts with concurrent consumers, zero writes
after any preflight failure, retention of all unsent items, and partial backend
failure without replaying successful writes.

## Financiador de persona a visita

`src/financiador/financiador.resource.ts` es el punto compartido para copiar la afiliación administrativa
de la persona a la cobertura efectiva de una visita. El contrato es:

| Financiador efectivo | Atributos de visita                                                        |
| -------------------- | -------------------------------------------------------------------------- |
| SIS                  | financiador, número de afiliación, estado SIS y fecha/hora de consulta SIS |
| Otra IAFAS           | financiador y número de póliza                                             |
| Autofinanciamiento   | solo financiador                                                           |
| Ausente              | ningún atributo dependiente; se devuelve una razón de revisión             |

La clasificación compartida distingue la ausencia de financiador de un
financiador no-SIS registrado explícitamente. El contrato de elegibilidad para
triaje es:

| Estado SIS      | Significado                                 | Triaje       | FUA            |
| --------------- | ------------------------------------------- | ------------ | -------------- |
| `active`        | SIS vigente con bundle completo             | permitido    | candidato      |
| `notApplicable` | Financiador explícito distinto de SIS       | permitido    | no corresponde |
| `missing`       | Financiador ausente o bundle SIS incompleto | revisar/Caja | no corresponde |
| `inactive`      | SIS no vigente                              | revisar/Caja | no corresponde |
| `pending`       | Acreditación SIS pendiente                  | revisar/Caja | no corresponde |
| `notConsulted`  | Acreditación SIS todavía no consultada      | revisar/Caja | no corresponde |

`notApplicable` nunca representa un financiador nulo o vacío. La función
`isTriageFinancingEligible` centraliza este criterio para Citas, Hoja Clínica y
Colas; no modifica la barrera propia de FUA, que continúa exigiendo SIS vigente.

La copia normaliza productos SIS legacy al concepto SIS y nunca usa DNI/CE/pasaporte/HCE ni identificadores
sin tipo como afiliación. La única excepción es `E-########` del tipo de afiliación temporal SIS configurado
(`68a90c20-eec8-433a-aa92-83e549d801db` por defecto), y solo cuando el financiador efectivo es SIS; el mismo
valor canónico debe existir en una lectura REST fresca como identificador vigente de ese tipo: una respuesta
vacía, obsoleta, malformada por separador o longitud (`E12345678`, `E 12345678`, `E-1234`, etc.) o con otro tipo
falla cerrado. Además, la persona debe tener estado SIS Vigente, fecha/hora ISO completa con zona y método
controlado `manual-web`, `setisis` o `siasis-adt`; importaciones o datos hidratados sin esa evidencia no habilitan
el E. También elimina complementos incompatibles y es idempotente para poder reparar una escritura parcial sobre
la misma visita. Con `onlyFillMissing`, el financiador elegido manualmente en la visita prevalece y no se
mezclan los complementos de una afiliación distinta. Si la visita no tiene financiador pero conserva número,
estado o fecha huérfanos, esos valores se eliminan antes de adoptar el financiador de la persona; nunca se
reclasifican como datos de la nueva IAFAS.

Las lecturas que autorizan un `E-########` usan URL única, `no-store` y la estrategia offline
`network-only-or-cache-only`; un error de red no se sustituye por un snapshot FHIR o de service worker. El inicio
de visita comparte un `AbortSignal` entre persona e identificadores y reutiliza ese resultado en la copia. Un
reintento descarta el intento anterior y vuelve a obtener ambas pruebas antes de persistir cobertura.

La visita conserva el snapshot verificado de financiador, número, estado y fecha, pero todavía no tiene un
atributo para el método de verificación. Por ello la procedencia permanece en la persona y se pierde al separar
el snapshot histórico; transportar método/usuario a visita y FUA requiere un cambio coordinado posterior.

En una sincronización explícita (`onlyFillMissing: false`), cambiar de financiador invalida primero el estado
SIS y los complementos anteriores. Al salir de SIS conserva el financiador previo como marcador recuperable
mientras prepara número/fecha y persiste el nuevo financiador al final. Al entrar a SIS confirma primero ese
financiador, antes de retirar los complementos de la IAFAS anterior, de modo que un fallo del commit conserve el
bundle original y cualquier fallo posterior quede visible como SIS pendiente. El estado SIS se escribe
siempre al final como marcador de commit. Si el financiador SIS no cambia pero cambia número, fecha o estado,
el estado anterior se elimina antes de cualquier modificación y se recrea al final. Así, un fallo parcial deja
una visita incompleta y visible para reintento, no una acreditación aparentemente válida.

Los UUID canónicos de atributos de visita son:

- Financiador: `3a988e33-a6c0-4b76-b924-01abb998944b`.
- Número de Seguro: `aac48226-d143-4274-80e0-264db4e368ee`.
- Estado de Acreditación SIS: `5e13e902-2030-4f65-b9d5-9a4810c9a603`.
- Fecha y Hora de Consulta SIS: `e3a66f60-4abe-4948-b323-7c4935d8eb8a`.

Estos cuatro tipos de atributo de visita y sus cuatro fuentes de persona son un
contrato canónico entre Hoja Clínica, Visitas Activas y FUA; no deben
sobreescribirse en un solo consumidor. La copia requiere conjuntamente `Get
People`, `Get Patients`, `Get Visits`, `Edit Visits` y `Get Visit Attribute
Types`. `canCopyFinanciadorToVisit` expone ese preflight y
`isFinanciadorCopyAuthorizationError` evita tratar 401/403 como fallos
transitorios reintentables.

La función segura no revierte ni bloquea la atención si falla una escritura administrativa: devuelve el
resultado para que cada flujo muestre recuperación visible. El inicio de consulta ofrece reintento sobre
la misma visita únicamente ante fallos transitorios; 401/403 producen una derivación determinística sin
un botón que volvería a fallar. Emergencia conserva su política no bloqueante.

## Offline visit queue contract

Operational queue reads used by appointment checkout, visit closure and patient
workflow cleanup explicitly request `cache: no-store`, including every search
page, each pre-write read and post-write reconciliation. The deployed offline
profile worker honors this as network-only: a cached empty queue or a cached
entry cannot confirm a close or authorize a retry. A network failure propagates
to the existing recovery flow; it never counts as successful cleanup. The
worker and frontend must be deployed together. Validate partial failures,
response loss, concurrent operators and more than one page in DEV/QLTY.

`useOfflineVisit` keys its data, error and loading state by patient UUID. Changing the requested patient immediately
returns an empty loading state, including the first committed render before effects run; late reads for the previous
patient cannot overwrite the new context. Consumers must not receive a previous patient's visit under a new UUID.

Automatic offline-visit creation refreshes local state only after a successful queue write, preventing rejected writes
from becoming automatic retry loops. Queue write and refresh failures are consumed without rendering session, storage,
endpoint, or patient details. Callers that explicitly create an offline visit remain responsible for handling the
returned promise and presenting fixed, non-technical feedback.

## Fresh patient vital-status guard

`fetchFreshPatientVitalStatus` and `assertFreshPatientIsAlive` always use a
unique, network-only REST request so a service-worker patient cache cannot
authorize a clinical write. Both accept an optional `AbortSignal`; offline
synchronization handlers must pass their item-scoped signal so an owner/session
change or cancellation cannot leave an untracked guard request running.

### Medication basket date intent

`DrugOrderBasketItem.startDateIsExplicit` is optional for persisted-draft
compatibility. Only `false` identifies an untouched current-time default;
`true` identifies a selected or retained historical date. Consumers must preserve
this marker when editing or persisting a draft. Missing markers conservatively
retain legacy date behavior. This client-only field is not sent to OpenMRS.

## Integrated clinical dashboards

Dashboard headings and descriptions preserve the casing supplied by their
translations. The shared header does not capitalize every word of clinical
instructions. The local browser regression checks this alongside narrow-panel
layouts used while a form is open.

`TabbedDashboard` accepts stable tab IDs, controlled selection, header actions
and React content in place of an extension slot. `mountActiveTabOnly` is opt-in;
existing consumers keep their extension slots mounted. Native Carbon keyboard
activation selects a section with the arrow keys; opt-in dashboards mount only
that section and reset local selection when the patient changes.
Removing a permitted tab falls back to the first available section. Clinical
apps own their permission checks and program policy before mounting readers.

`createClinicalDashboardLink` uses the existing enrollment reader and expression
evaluator to give a program one direct sidebar entry with its established
visibility policy. Loading or failed enrollment reads do not expose that entry.
The standard extension-slot `remove` configuration hides replaced folders while
their registered routes and lifecycles remain available.

The explicit-patient workspace launcher does not inherit another patient's group
or accept conflicting patient UUIDs. A pending visit prompt cannot open its form
after the owning view unmounts or changes patient. It resolves the patient's
workspace group again after the visit prompt so the new visit context is retained.

## Mother–child history navigation

`MotherChildRelationships` displays explicit EmrApi mother–child relationships
in either direction. Its owner supplies the existing clinical read permission,
the current patient's role in the relationship, and its translation namespace.
It mounts no reader without that permission. Links use the related patient's
name and UUID and open the native patient chart with its existing access guards.
The resource `useMotherAndChildLinks` is also used by the maternal relationship
editor; it loads every REST page without requiring an active inpatient visit.

A failed or incomplete lookup never reports that the relationship is absent.
Deployment acceptance must verify the canonical EmrApi metadata mapping, the
frontend relationship type, both directions with synthetic patients, and backend
permissions for the intended clinical profiles. There is no relationship REST
fallback when that mapping is missing. This reader neither infers kinship from
concepts or identifiers nor copies observations between patient charts; a family
relationship alone does not identify a pregnancy or birth episode.

### Clinical form selector layout

`FormsSelectorWorkspace` is a Workspace2 view shared by the CRED and maternal
selectors. Its native shell covers the previous workspace; the form list owns
vertical scrolling while the Cancel/Close forms actions remain visible. Keep this
component within the Workspace2 runtime context, including its patient-scoped
parent window. The layout does not change encounter selection or submission.

Cancel and Back restore the configured parent through `launchWorkspace2` with
the selected patient UUID. The native runtime retains a compatible open parent
and its patient/visit context; a newly opened parent also receives the patient.
They must not open a second legacy workspace over the native window.

Closing this selector invokes the consumer callback and closes the workspace. It
does not save or sign a clinical record: each form owns its confirmed submission.
CRED refreshes its history on close; the maternal selector supplies no separate
completion action. Form rows use Carbon Link's supported `as="button"` rendering
to preserve link styling while providing native focus, Enter and Space activation
without submitting an ancestor form.

### Revalidation after a confirmed encounter save

The existing `invalidateVisitAndEncounterData` helper accepts the provider cache
from `useSWRConfig`. FormEntry passes that cache when it closes after a save so
patient encounter/history and observation readers refresh together, including
REST pagination and the structured FHIR observation keys used by vitals.

SWR 2.5.1 excludes infinite aggregates from key-filter mutations. The helper uses
the public key filter and `swr/infinite` serialization API, clears only matching
page data through `mutate`, and revalidates the existing aggregates so every
loaded page is fetched. It does not access private cache fields or add widget
subscriptions. Other patients and metadata are excluded; the existing current
visit callback remains responsible for the active visit. These are cache reads,
not another clinical save or inferred episode.

### Duplicate active condition responses

The condition REST writer maps Core's `Condition.activeDuplicate` field
validation to a translated, actionable message. The server owns duplicate
validation, including concurrent writes; the frontend does not deduplicate or
remove clinical history. This requires the companion Core change for
sihsalus/sihsalus#366. Older servers keep their existing persistence behavior.

The concept-set antecedent form waits for demographics belonging to its patient
before enabling a save. Its date picker and submit validation reject personal
onset dates before the patient's birth calendar day, including edits; the birth
day itself is valid. Existing family antecedents retain their exception. Missing
birth dates do not invent a lower bound. CRED and Maternal Health share this rule.

## Records of some forms

`FormEncounters` is the card of a chart page whose records are made with forms: it lists
them, opens their answers, and records, corrects and deletes them. Give it the forms by
their published names. It joins the records of every version of a form, corrects each one
with the version that made it, only offers the forms that the server has published and
that match the age and the sex of the patient, and says so when there is none. A form with
`listedOnly` belongs to the page of another programme: its records are shown, but it is not
offered. Psychology, physical therapy, screenings and case follow-up use it. `usePublishedForms` and `MissingFormNotice` serve pages
with another layout.

## Published REST forms

`resolvePublishedForm` shares the strict REST Form resolver formerly maintained by
CRED. It verifies an explicit UUID or a unique exact search match, published and
retired flags, and optional exact name/version. An incomplete search fails closed.
It never substitutes a different schema for historical editing. The form engine's
local JSON registry loader serves a different contract and does not verify REST
metadata. CRED and immunization consumers retain their own clinical defaults.
