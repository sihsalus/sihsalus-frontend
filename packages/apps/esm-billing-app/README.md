# O3 Billing App

![OpenMRS CI](https://github.com/openmrs/openmrs-esm-billing-app/actions/workflows/ci.yml/badge.svg)

A frontend module for O3 that manages healthcare billing workflows. It allows users to:

- Make, change, charge, print and remove bills
- See the bills of a patient in their chart
- Configure billable services and their prices, cash points and payment methods

This frontend module depends on the backend [Billing Module](https://github.com/openmrs/openmrs-module-billing). It also uses core OpenMRS REST APIs for visit attributes (to know who pays for a visit) and concept lookups (to resolve service types and exams).

For more information, please see the
[OpenMRS Frontend Developer Documentation](https://openmrs.atlassian.net/wiki/x/IABBHg).

## Local development

Check out the developer documentation [in the OpenMRS Wiki](https://openmrs.atlassian.net/wiki/x/IABBHg).

This repo uses [yarn](https://yarnpkg.com).

To install the dependencies, run:

```bash
yarn
```

To start a dev server, run:

```bash
yarn start
```

Once the dev server launches, log in and select a location. You will get redirected to the home page. Once there:

- Navigate to the Billing dashboard on the left panel to view and charge the bills. Additional billing functionality exists in the Patient Chart. You'll also find the Billable Services dashboard in the System Administration page.

## Bills

`/openmrs/spa/home/billing` lists the bills of every patient, at first only those to be paid, and opens each one to charge it. The chart of a patient lists only theirs.

| What | Privilege of the application |
| --- | --- |
| Seeing and printing bills | `app:home.facturacion` |
| Making, changing, charging and removing them there | `app:home.facturacion.editar` too |
| Seeing the bills of a patient in the chart | `app:hoja.clinica.facturacion` |
| Making a bill in the chart | `app:hoja.clinica.facturacion.editar` too |

The backend asks for its own privileges besides these: `View Cashier Bills`, `Manage Cashier Bills`, `Delete Cashier Bills` and, to choose a cash point, `Manage Cashier Metadata`. Whoever makes or charges a bill also has to be registered as a provider. Version 2.5.0 of the backend module asks for `Delete Cashier Bills` but never creates it, so the content package has to define it before anybody can remove a bill; until then the button is not offered.

What the backend does with a bill, and the pages take into account:

- A bill needs a cash point. The form remembers the last one that was chosen in each computer.
- The services of a bill can only change until its first payment.
- The lines that do not come back to the backend when a bill changes are deleted for good, those removed before included. The form reads the bill again and sends all of them.
- A payment cannot be corrected: the backend can void it, but the bill stays as paid. That is why the pages do not offer it, and read the bill again before recording one.
- The backend makes bills by itself, for each laboratory order whose exam has a service and for each prescription of a drug that is in the inventory. When the order is cancelled, its bill remains without services.
- There is no search of payments by date, so there is no daily closing of a cash point.

What is printed is an internal document, and does not replace a tax invoice or receipt.

## Administration pages

`/openmrs/spa/billable-services` opens with the privilege `app:serviciosFacturables`, and its menu has three pages:

| Page | What it administers |
| --- | --- |
| Services | What can be charged, and its price with each payment method |
| Cash points (`/cash-point-config`) | Where patients pay |
| Payment methods (`/payment-modes-config`) | How patients pay |

Adding, changing or removing also needs `app:home.facturacion.editar`. What the backend does behind these pages:

- A service is disabled instead of removed, because bills name it. A disabled service cannot be added to a bill.
- A service with an exam is charged by itself: each laboratory order for that exam adds the service to a pending bill, with its first price. The backend only charges the first enabled service with that exam, so the form does not let two of them have the same one.
- Removing a cash point needs a reason, which the backend keeps.
- Reading the cash points needs the backend privilege `Manage Cashier Metadata`.

## Running tests

To run tests, run:

```bash
yarn test
```

To run tests in `watch` mode, run:

```bash
yarn test:watch
```

To run a specific test file, pass a pattern:

```bash
yarn test -- billing-dashboard
```

To generate a `coverage` report, run:

```bash
yarn coverage
```

This repo also includes a `yarn verify` script that runs linting, type checking, and tests via Turbo.

To run end-to-end tests, run:

```bash
yarn test-e2e
```

This command delegates to the shared root Playwright runner using the billing suite config at `e2e/billing/playwright.config.ts`.

Read the [e2e testing guide](https://openmrs.atlassian.net/wiki/x/Z8CEAQ) to learn more about End-to-End tests in this project.

## Configuration

You can customize billing behavior using OpenMRS frontend config overrides.

### Example Config

```json
{
  "@openmrs/esm-billing-app": {
    "defaultCurrency": "UGX",
    "patientCategory": {
      "policyNumber": "<visit-attribute-type-uuid>",
      "insuranceScheme": "<visit-attribute-type-uuid>"
    },
    "serviceTypes": {
      "billableService": "<concept-set-uuid>"
    }
  }
}
```

All UUIDs must reference resources that exist in your OpenMRS instance. See `src/config-schema.ts` for defaults and detailed descriptions of each property. Configuration can be managed via the app shell or import-map-deployer.

#### Visit attribute types

The `patientCategory` config keys map to the visit attribute types that say who pays for a visit. They are shown with the visit, and the following must exist in your backend:

| Config key | Purpose | Default UUID |
| --- | --- | --- |
| `policyNumber` | Insurance policy number | `aac48226-d143-4274-80e0-264db4e368ee` |
| `insuranceScheme` | Insurance scheme name | `3a988e33-a6c0-4b76-b924-01abb998944b` |

#### Service types

`serviceTypes.billableService` is optional. When it has the UUID of a concept set, a service can have one of its members as its type. Without it, services have no type.

### Demo content alignment

If you are using the [demo content package](https://github.com/openmrs/openmrs-content-referenceapplication-demo), the following backend seeds are relevant (paths relative to that repo):

- Billable services: `configuration/backend_configuration/billableservices/billableServices.csv`
- Payment modes: `configuration/backend_configuration/paymentmodes/paymentModes.csv`
- Cash points: `configuration/backend_configuration/cashpoints/cashPoints.csv`
- Visit attribute types: `configuration/backend_configuration/attributetypes/attribute_types-core_demo.csv`
- Receipt number generator: `configuration/backend_configuration/globalproperties/billing-core_demo.xml`

The following frontend config defaults match UUIDs seeded by the demo content:

| Config key | Default UUID | Demo content match |
| --- | --- | --- |
| `patientCategory.policyNumber` | `aac48226...` | "Insurance Policy Number" visit attribute type |
| `patientCategory.insuranceScheme` | `3a988e33...` | "Insurance Scheme" visit attribute type |

## Troubleshooting

If you notice that your local version of the application is not working or that there's a mismatch between what you see in the configured SIH Salus backend, you likely have outdated versions of core libraries. To update core libraries, run the following commands:

```bash
# Upgrade core libraries
yarn up openmrs@next @openmrs/esm-framework@next
```

### Reset version specifiers to `next`. Don't commit actual version numbers

```bash
git checkout package.json
```

### Run `yarn` to recreate the lockfile

```bash
yarn
```

Please see the [Implementer Documentation](https://wiki.openmrs.org/pages/viewpage.action?pageId=224527013) for more information about configuring modules.

## Design Patterns

For documentation about our design patterns, please visit our [design system](https://zeroheight.com/23a080e38/p/880723--introduction) documentation website.

## Deployment

See [Creating a Distribution](https://openmrs.atlassian.net/wiki/x/IABBHg) for information about adding frontend modules to a distribution.

## Contributing

For more information on how to get started, please refer to [OpenMRS Frontend Developer Documentation](https://openmrs.atlassian.net/wiki/x/94ABCQ).

Detailed documentation on the Billing Module can be found [in the OpenMRS Wiki](https://openmrs.atlassian.net/wiki/x/0w2bAQ).
