<div id="top"></div>

:wave: _New to O3? Be sure to review the [OpenMRS 3 Frontend Developer Documentation](https://o3-docs.openmrs.org/)._ :teacher:

# OpenMRS ESM Form Engine Library

![GitHub release](https://img.shields.io/github/v/release/openmrs/openmrs-esm-form-engine-lib)
![OpenMRS CI](https://github.com/openmrs/openmrs-esm-form-engine-lib/actions/workflows/ci.yml/badge.svg)

<img src="readme/form-engine.jpeg" alt="https://raw.githubusercontent.com/openmrs/openmrs-esm-form-engine-lib/main/readme/form-engine.jpeg" >

The OpenMRS Form Engine is a React library that enables the creation and rendering of standardized medical forms within the OpenMRS 3 (O3) ecosystem. It provides a flexible, JSON-based form schema system with built-in validation, conditional rendering, and multilingual support - making it ideal for complex healthcare data collection needs.

O3 form schemas are written in JSON and conform to the [O3 standard JSON schema spec](https://github.com/openmrs/openmrs-contrib-json-schemas/blob/main/form.schema.json) which defines the structure and constraints of the form data. The [O3 reference application](https://o3.openmrs.org/openmrs/spa) ships an embedded [Form Builder](https://github.com/openmrs/openmrs-esm-form-builder) that users can leverage to build forms interactively, using the interactive schema builder, or by writing code into the built-in JSON schema editor.

The Form Engine is a versatile library that can be integrated into any frontend module within the O3 ecosystem that requires form rendering capabilities. It's currently used in the following modules:

- [Form Builder](https://github.com/openmrs/openmrs-esm-form-builder) - where the form rendering in the Form Preview component is powered by the Form Engine
- [Patient Chart](https://github.com/openmrs/openmrs-esm-patient-chart) - specifically in the form engine wrapper app where the form engine is used to render clinical forms in the patient chart workspace

Key features of the Form Engine include:

- **Validation** - The form engine enables the validation of form data based on the form schema. Arbitrarily complex validation rules can be defined within the schema and evaluated by the form engine.
- **Subforms** - The form engine supports the rendering of subforms within a form. This allows for the creation of complex forms that can be reused across multiple forms.
- **Conditional rendering** - The form engine supports the conditional rendering of form fields based on the values of other form fields. This allows for the creation of dynamic forms that can adapt to the user's input.
- **Data sources** - The form engine supports the use of data sources to populate form fields. This allows for the creation of forms that can be populated with data from external sources.
- **Expression helpers** - The form engine supports the use of expression helpers to evaluate expressions within the form schema. This allows for the creation of complex expressions that can be evaluated by the form engine.
- **Translations** - The form engine supports translations for various elements such as action items, notifications, validators, and questions within the forms. Translations for pages, sections, and question labels are retrieved from the backend.
- **Drug orders** - The form engine facilitates drug orders by enabling the launch of the drug order basket. This feature allows users to add drugs along with medication details contained in the template for the specified drug.
- **Lab orders** - The form engine supports lab orders created using observations (obs) by utilizing the testOrders type on a specific question.
- **Markdown/ Read only fields** - The form engine includes support for read-only fields embedded within forms. These fields are utilized to provide additional information or guide users without allowing input.
- **Multiple form rendering modes** - The form engine provides several rendering modes that can be used to render forms in different contexts, including:
  - **Enter Mode** - This is the default mode that allows the user to enter data into the form. The form is rendered in a read-write mode.
  - **Edit Mode** - This mode allows the user to edit data that has already been entered into the form. The form is rendered in a read-write mode.
  - **View Mode** - This mode allows the user to view data that has already been entered into the form. The form is rendered in a read-only mode.
  - **Embedded View** - This mode is a condensed version of the `view mode` without the section headers and form actions. It can be used to display entered form data within a widget.

### Literal dropdown answers

The local O3 fork supports `answers[].value` on `select` fields backed by Text
observations. The dropdown and observation display adapter use the same literal
value and translated label. An existing text value absent from the current list
remains visible and selectable; rendering does not replace it or infer an answer.
Coded answers still use `answers[].concept`. Content owns the option lists and
concept datatypes. The regression tests cover selection, payload/reload/display,
previous text and coded-answer compatibility. These tests do not replace a
clinical save/reload check against the deployed backend.

### Initial section expansion

The renderer honors each section's declarative `isExpanded` value on first
render. Manual section toggles retain entered values; subsequent expand/collapse
all actions still override the initial state. This fixes the local fork's prior
behavior of always opening all sections, including optional outpatient history.

### Date and time layout

Date and time fields wrap to the available form width. Native time inputs retain
enough room for the browser's locale-specific period and picker, including
validation feedback. These scoped styles apply to all consumers of `DateField`;
they do not change date values, timezone handling, schema validation or submission.
The calendar container can shrink so date and time share a row in a 480px
form panel, while narrow panels still stack them. The existing
`styles.browser.spec.js` regression covers these intermediate panels as well as
narrow desktop panels and mobile width; deployed-form acceptance remains a
separate QLTY check.

### Numeric precision

The existing concept lookup includes native absolute bounds and decimal policy.
The input and submission validator share their resolution in `form-validator`
and reuse `esm-utils`' plain-number parser. Schema bounds can narrow the catalog
but cannot relax it; absent bounds do not become zero. These are absolute
recordability limits, not normal/critical ranges or clinical interpretations.

A number field rejects decimals when its schema sets `disallowDecimals` or its
loaded concept explicitly sets `allowDecimal: false`. A concept permitting
decimals does not override a stricter schema. Missing concept metadata does not
invent an integer restriction; required-field and numeric bounds checks still
apply. Regression cases are in `src/validators/form-validator.test.ts`.

### Fail-closed encounter editing

An edit session must load the encounter selected by `encounterUUID` before rendering editable values or accepting a
submission. If that load is forbidden or fails, the engine shows a generic error without backend details and removes
the submission workflow. The encounter processor independently rejects edit submissions that do not contain the
expected encounter identity, so a failed update cannot degrade into creating or editing a different encounter.

Schema loading is scoped to the form, encounter and form intent. Switching that
identity hides the previous schema immediately; a previous error cannot poison a
later successful load. Late responses after switching or closing cannot replace
the current schema or install translations. Copies/updates with the same form UUID
keep the mounted session while loading, then the hook returns the newly loaded
schema; a failed load discards the previous schema and reports only a fixed generic
error. This does not establish live renderer/dirty-field reconciliation for schema
edits, or the cause of an error observed in a deployed environment.

### Text area limits

When a schema declares a positive `questionOptions.maxLength`, a text area shows
Carbon's helper/error feedback shows the character count and the shared validator
rejects values above that limit. It deliberately does not use Carbon's
`enableCounter`, which adds HTML `maxlength` and truncates pasted input.
Full text, including historical values above the limit, remains visible for
explicit correction before saving. Counts and validation use UTF-16 units.
Schemas without a limit retain their previous behavior.

Date fields display their existing validator errors beside the calendar.
A schema that prohibits future dates also constrains the calendar to today;
date/time validation still checks the actual instant. Historical dates remain
editable, subject to the schema's existing clinical rules.

### Schema-only preview

`FormPreview` renders an in-memory schema through the existing schema loader,
processor factory and field components. It mounts a separate provider context
without the clinical submission lifecycle or patient loader. The preview
processor reuses schema preparation and default-value logic, has no clinical
history/dependency hooks, and rejects direct submission. Ordinary `FormEngine`
patient and encounter checks remain required.

Preview sessions reset when schema content changes. Their translations and page
observer state are isolated from clinical sessions. Empty forms complete their
initial-value load through the common hook; nonempty forms wait for fields,
adapters and context dependencies before initializing values once.

Built-in controls and metadata datasources are available; custom controls,
custom datasources, workspace launchers and file actions render a descriptive
placeholder. Concept and referenced-form reads use the existing authorized
endpoints. This is a schema preview, not a simulation of clinical submission or
patient-dependent calculations.

### Observation field identity and encounter roles

Observation initialization first matches the persisted field path and concept.
The legacy concept fallback applies only to observations without a field path;
it must never claim a value identified as belonging to a different field. This
prevents empty conditional fields from voiding another field's observation when
their published schema shares a concept. Existing UUIDs and original schemas
remain unchanged; this safeguard does not resolve clinical terminology debt.

Checkboxes and searchable multi-selects derive their selection from the current
form value. Loading an existing encounter or resetting a form must update the
display without submitting a change; removing one answer preserves the others.
The input must not maintain a second copy of the persisted selection.

For coded radio questions, the group reports each new choice once. Activating
the already selected answer clears it. Changing answers by label or keyboard
keeps the checked option aligned with the value sent to the form, including
when editing a loaded observation. Loading or resetting the field emits no
change. The radio component tests exercise these behaviors in the local fork.

Non-searchable checkbox groups display the same schema validation errors and
warnings as searchable multi-selects using Carbon's group validation props.
The visible group message describes each checkbox for keyboard and screen-reader
users; errors take precedence over warnings, and clearing validation removes the
association. Readonly groups retain Carbon's readonly validation behavior.
Rendering this feedback does not change validation rules or submission handling.

Encounter role suggestions read the complete active catalog and filter partial
names locally. OpenMRS' `q` search can require an exact name. A failed or repeated
page rejects the lookup rather than presenting an incomplete catalog.

## Documentation

Read the full docs in the OpenMRS Wiki [here](https://openmrs.atlassian.net/wiki/spaces/projects/pages/68747273/O3+Form+Docs).

## Adding and Managing Translations

The Form Engine uses a combination of frontend and backend features to support translations.

- **Frontend translations** - Translations for static strings within the library are managed using Transifex, a localization platform that allows for the translation of strings. This repository being a library, the language specific translations are managed within the [esm-form-engine-app](https://github.com/openmrs/openmrs-esm-patient-chart/tree/main/packages/esm-form-engine-app) in the [Patient Chart](https://github.com/openmrs/openmrs-esm-patient-chart) repository and are loaded dynamically based on the user's locale.
- **Backend translations** - Translations for pages, sections, and question labels are retrieved from the backend. These are loaded automatically based on the concept translations as well as the form translation files included within the distribution.

You can read more about translations in the [OpenMRS Wiki](https://openmrs.atlassian.net/wiki/spaces/docs/pages/105512985/How+to+Translate+OpenMRS)

## Getting started

_NB: The Form Engine is a React library, not a standalone [O3 frontend module](https://openmrs.atlassian.net/wiki/spaces/docs/pages/151093806/Overview+of+Frontend+Modules). It can only be consumed by bundling it within a frontend module that incorporates it within a UI workflow._

### Prerequisites

- [Node.js](https://nodejs.org/en/about/releases) 20 or later (LTS version recommended)
- [Yarn](https://yarnpkg.com/) 4.x or later (We use Yarn as our package manager)
- [Git](https://git-scm.com) (for version control)

### Installation

```bash
yarn add @sihsalus/esm-form-engine-lib@latest
```

### Local development

#### Clone the repository

```bash
git clone git@github.com:openmrs/openmrs-esm-form-engine-lib.git
```

Or using https:

```bash
git clone https://github.com/openmrs/openmrs-esm-form-engine-lib.git
```

#### Install dependencies

```bash
yarn
```

#### Build the library

```bash
yarn build
```

#### Link the library to the consuming frontend module

To test your local Form Engine changes, you'll need to link the library to a frontend module that uses it (like Form Builder or Patient Chart). Here's how:

1. Build the library

```bash
yarn build
```

2. Copy the relative path to the built library

Copy the relative path to the built library by running the following command on Mac:

```bash
pwd | pbcopy # copy the path to form-engine-lib to the clipboard
```

Or the equivalent command on Linux:

```bash
# Copy the path to clipboard
pwd | xclip

# Link the library using the copied path
yarn link `xclip -o`
```

3. Symlink the library to the consuming frontend module

Then run the following command from the root of the consuming frontend module. For example, if you are working on the `openmrs-esm-form-builder` module, you would navigate to the root of the module and run:

```bash
yarn link `pbpaste` # paste the path to the openmrs-form-engine-lib where `pbpaste` is the command to paste the clipboard content
```

4. Run the consuming frontend module

After linking the library, run the relevant `start` command from the frontend module. For example, if you're working on the form builder module, you would run:

```bash
yarn start
```

Whereas for the patient chart you would have to start the Form Engine Lib frontend module like so:

```bash
yarn start --sources packages/esm-form-engine-app
```

You could also optionally proxy to a different backend where your forms are hosted by appending `backend` followed by the URL to the backend. For example:

```bash
yarn start --sources packages/esm-form-engine-app --backend https://link-to-my-backend.com
```

#### Troubleshooting linking issues

You might run into dependency version mismatches when attempting to link the library to the consuming frontend module. `@carbon/react` is a common culprit. If you see an error like this in your terminal after running `yarn link`:

```sh
@carbon/react@npm:1.74.0 [5ffd1] conflicts with parent dependency @carbon/react@npm:1.60.3 [faad]
```

That's because the consuming frontend module is using a different version of `@carbon/react` than the Form Engine Lib.

To resolve this, you set a `resolutions` field in your consuming frontend module's root `package.json` file to force the use of the same version of `@carbon/react` in the Form Engine Lib.

```json
"resolutions": {
  "@carbon/react": "1.60.3"
}
```

Once you've added the `resolutions` field, you'll need to run `yarn` again to install the dependencies. After that, you should be able to link the library to the consuming frontend module and run the consuming frontend module without any issues.

### Production

Note that in addition to this library, other form engine alternatives exist within the O3 ecosystem, including:

- [The HTML Form Entry module](https://github.com/openmrs/openmrs-module-htmlformentry)
- [The Angular Form Engine](https://github.com/openmrs/openmrs-ngx-formentry)

To use this library as the default form engine in your O3 instance, you will need to add this to your [spa-assemble-config.json](https://github.com/openmrs/openmrs-distro-referenceapplication/blob/main/frontend/spa-assemble-config.json) file:

```json
{
  "frontendModules": {
    // Add this line to the list of frontend modules
    "@openmrs/esm-form-engine-app": "next"
  }
}
```

**NB**: _If you are currently using the Angular Form Engine (@openmrs/esm-form-entry-app), you will need to remove it from your importmap and replace it with the Form Engine App (@openmrs/esm-form-engine-app). The two libraries are not compatible._

### Report an issue

- [File an issue](https://github.com/openmrs/openmrs-esm-form-engine-lib/issues)
- [Post in the react-form-engine Slack channel](https://openmrs.slack.com/archives/C04QZ5DDVMG)

## Contributing

Contributions are what makes the open-source community such an amazing place to learn, inspire, and create. Any contributions you make are **greatly appreciated**. Read our [contributing guide](https://o3-docs.openmrs.org/docs/frontend-modules/contributing) for more information on how to contribute.

## License

Distributed under the MPLv2 with Healthcare Disclaimer License. See `LICENSE.txt` for more information.

<p align="right">(<a href="#top">Back to top</a>)</p>

### Encounter role selection

Catalog selectors expose their invalid state on the input when validation fails.
This includes generated encounter-role fields. Selecting an allowed role retains
the selected UUID and clears the invalid state once field validation resolves.

A catalog without the generic `Clinician` role has no implicit default role.
The first catalog item may be `Unknown` or belong to another profession.
Content can set `isSearchable: false` to show the existing role catalog without
typing. CRED uses explicit nursing/medical role selection; the authenticated
provider remains the default responsible professional and editing retains the
stored provider and role. Encounter roles do not grant clinical privileges.

When no default role exists and the encounter/program history is empty, custom
dependencies may remain uninitialized. Submission still honors an explicitly
selected encounter role; it neither dereferences missing dependencies nor assigns
an implicit role. This addresses sihsalus/sihsalus#373 and #374. The helper
regression reproduces the original failure and covers absence of a selected role.
Manual save/reload of CRED physical examination and visual screening remains a
QLTY acceptance check.

For schemas without an `encounterRole` question (including social history),
`EncounterFormProcessor` adds a required role selector using the existing active
catalog. It appears next to a visible provider question when available, otherwise
in its own visible section. Existing role questions, their restrictions and the
stored form UUID/version remain unchanged. A schema with no visible editable page
gets a separate role page; form-level readonly still applies.
A hidden, disabled or read-only role question keeps its content-defined restrictions.
New encounters use the role supplied by that question’s configured default or
calculation, or the existing catalog default. In edit mode a managed role must
match a recorded association for the same provider. If the form cannot resolve
the role, validation keeps the entries and asks the user to contact the form
administrator. Granting manual role selection requires a change by the form owner.
Schema previews do not acquire this runtime field or its metadata lookup.

Submission rejects a missing or blank role before identifier, attribute, program
or encounter writes. The message preserves the entered form values and asks for
the responsible professional's role. A provider association on the login account
does not supply this role. There is no fallback to the first catalog entry or a
profession inferred from the login name.

Editing with a provider field initializes the original provider/role pair. Without
that field, an editable form only reuses the current provider's own recorded role;
readonly views display the recorded role. Existing pairs are retained, an identical
pair is not appended again, and choosing a different pair adds it without rewriting
the previous association. This is encounter metadata, not an RBAC permission grant.

The #409 regression covers a missing generic role, the generated selector, explicit
CRED role fields, submission before/after selection, and existing encounter identity
and provider-role preservation. Backend save/reload with a restricted QLTY test
account remains required before deployment; local tests mock transport and do not
establish server persistence.
