# openmrs

The one stop CLI for using the OpenMRS 3.0 Frontend app.

## Prerequisites

This SIH Salus fork requires Node.js 24 or later; use the repository's supported
Node 24 and Yarn versions for development and validation.

## OpenMRS 10 tooling and shell packaging

The framework workspaces, npm app shell, and this local CLI use OpenMRS 10.0.0.
The CLI keeps the repository's CommonJS entry point and Rspack 2 integration;
upstream 10.0.0 uses ESM and Rspack 1. Its OpenMRS 10 behavior is ported onto
these local contracts rather than replacing them with an incompatible build.
`openmrs develop` waits for each local module's first successful compilation
before publishing its dynamic import map. Invalid or failed local builds stop
startup instead of advertising an unavailable module.
The app shell is patched with the repository's source-build configuration so the assembled SPA
still includes the repository-owned service worker, branded manifest, and safe
localized startup errors. Validate the patch with
`node --test packages/tooling/scripts/build-app-shell.test.js`, then build and
assemble the SPA. The upstream Rspack configuration alone does not emit this
repository's required service worker.

## CLI startup contract

The CommonJS entry point creates a parser with the
[yargs 18 factory and `hideBin(process.argv)`](https://github.com/yargs/yargs/blob/v18.1.0/README.md#usage).
Do not use the removed singleton API: it prevents every command, including
`--help`, from starting. This also affects `yarn start`, `yarn serve`, and the
clinical/laboratory E2E web server.

`yarn workspace openmrs test` exercises the emitted CommonJS with the installed
yargs: root/command help must exit successfully, unknown options must fail, and
explicit/default `start` must preserve typed arguments. These local regressions
replace command side effects and require no backend, browser or credentials.
After `yarn workspace openmrs build`, also check `yarn openmrs --help` against the
compiled entry point. Clinical E2E acceptance remains a separate environment gate.

## Installation

You can run the tool without installation using `npx`, which is part of NPM. Just make sure to fulfill the prerequisites.

Alternatively, install the application globally using `npm i openmrs -g`. Then you can run the tool without `npx`, e.g., instead of `npx openmrs ...` you run `openmrs ...`.

## Available Commands

The following commands are available. For an up-to-date help on your installation run `npx openmrs --help`.

The `--help` flag can also be applied to any command below, resulting in detailed information about the available options.

### `start`

> For developers.

Starts the app shell configured for the SPA reference application. Includes a default import map working against a working snapshot on the CDN.

Use `--host 127.0.0.1` or `--host ::1` to listen on a loopback interface.
The default `localhost` setting listens on `0.0.0.0`.

With `--open`, the CommonJS CLI loads the browser launcher's ESM default export
only after the server is listening. A module-loading or browser-launch failure
must leave the server running and show the existing safe warning. Headless
environments should omit `--open`.

Example:

```sh
# run the command
npx openmrs
```

### `develop`

> For developers and implementers.

Performs a debug build of the app shell and runs it against a given OpenMRS backend. Can be proxied to any network and used with any import map configuration.

`--support-offline` defaults to `false`, so startup does not read a packaged
service worker. When enabled, the CLI requires that worker and fails startup if
it is missing. `yarn start` still validates and serves the separately assembled
SPA in `dist/spa`, including its required service worker.

Example:

```sh
# run the command
npx openmrs develop
```

### `build`

> For implementers.

Builds the app shell with a given configuration. Provides the assets necessary for the app shell in a distribution.

Example:

```sh
# run the command
npx openmrs build
```

### `assemble`

> For implementers.

Assembles npm module assets and writes an import map for a distribution.
The CLI reads the first string entry in `browser`, `module`, or `main` order.
A module with its entry in a build directory includes the chunks and routes in
that directory. A package-root entry publishes the entry file itself.
Asset extraction accepts regular files and directories. Each archive must
contain its declared entry as a regular file, including on repeat assemblies.

Both the CLI and the SIH Salus image accept npm versions, ranges, tags and
aliases, local `.tgz` files and HTTP(S) tarballs. Registry downloads must match
the checksum in the published manifest. Supply an already built npm tarball
for modules developed in a Git repository or local directory, including
their entry, chunks and routes.

The interactive survey skips modules by default. For each included module,
press Enter to use the version listed by the npm registry or enter an exact
semantic version. Use `--mode config` for scripted assembly.

Example:

```sh
# run the command
npx openmrs assemble
```
