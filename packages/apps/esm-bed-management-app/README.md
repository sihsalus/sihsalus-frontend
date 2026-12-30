# Bed Management App

A frontend module for managing the beds of a hospital: which ones each ward has,
their type, their status and what sets them apart (tags). It does not provide any
functionality related to patients, such as assigning patients to beds: the ward app
does that.

Requires [openmrs-module-bedmanagement](https://github.com/sihsalus/openmrs-module-bedmanagement)
to be installed on the OpenMRS server, and the privilege `app:administracionCamas`.

## Pages

- **Summary**: the available beds of each ward. A ward opens the list with its beds.
- **Beds**: every bed, with a search and filters by ward, status, type and tag. The
  filters are kept in the address.
- **Bed types** and **Bed tags**: the options for the beds.

A name opens its form at the side of the page (`bed-form-workspace`,
`bed-type-form-workspace` and `bed-tag-form-workspace`), where it can also be removed.
The lists, fields and buttons are the shared ones of `@openmrs/esm-patient-common-lib`.

The wards are the locations with the tag `Admission Location`, which the server module
does not let one configure. The content package does not provide beds, types nor tags:
they are entered here from the real beds of the hospital.

## Rules that come from the server module

- A bed with a patient is occupied whatever its status says. Its ward and its status
  change only when the ward app assigns or discharges the patient, so the form does not
  offer them, and it does not offer the status Occupied for an empty bed.
- The status of a bed is sent only when somebody changes it, and the beds are read again
  before saving, because a patient may have been assigned while the form was open.
- A bed takes its type by the name of the type, so two types cannot have the same name.
- The server accepts two beds with the same number in a ward. The form does not.
- Every bed needs a row and a column that no other bed of its place has. No page shows
  them, so the form uses the next free ones.
- A bed number and the short name of a type have 10 letters at most.
- A type that was used by any bed, even a removed one, cannot be removed.
- A tag that is removed would stay in its beds, so they lose it first.

## Tests

`src/bed-administration/bed-administration-table.test.tsx` adapts the
[OpenMRS table tests](https://github.com/openmrs/openmrs-esm-patient-management/blob/df9d1478f6786ca65541f1a6b6ffdb91f8223fb2/packages/esm-bed-management-app/src/bed-administration/bed-administration-table.test.tsx)
under MPL-2.0. The tests use `test-utils/bed-server.ts`, a synthetic hospital in memory
that answers, and refuses, what the server module does. No backend is contacted.

```sh
yarn workspace @sihsalus/esm-bed-management-app test
yarn workspace @sihsalus/esm-bed-management-app typescript
yarn workspace @sihsalus/esm-bed-management-app lint
yarn workspace @sihsalus/esm-bed-management-app build
```

Backend persistence and patient admission/transfer remain separate acceptance checks
against coordinated DEV/QLTY; they are not established by these component tests.
