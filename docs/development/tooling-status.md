# Configuración y validación del repositorio

[Documentación](../README.md) · [Desarrollo local](README.md)

La limpieza conserva las configuraciones que todavía tienen consumidores
activos. La simplificación de TypeScript y la migración a tipos nativos de
Vitest no requieren retirar estos contratos.

La [migración al compilador nativo](typescript-native.md) documenta TypeScript 7,
la compatibilidad de API que aún se necesita y el benchmark reproducible.

| Área                  | Fuente                                                                                                                                            | Consumidores y contrato                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Yarn                  | [`.yarnrc.yml`](../../.yarnrc.yml), [`package.json`](../../package.json)                                                                          | Instalación inmutable con Yarn 4.18.1 y `node_modules`; los scripts de Turbo, Biome y TypeScript dependen de esa estructura. |
| Node                  | [`.nvmrc`](../../.nvmrc)                                                                                                                          | Selección de Node 24 para desarrollo, alineada con el entorno de CI.                                                         |
| Telemetría            | [`.env.yarn`](../../.env.yarn)                                                                                                                    | Yarn inyecta los opt-outs; Turbo los propaga según `globalPassThroughEnv`. No contiene credenciales ni sustituye `.env`.     |
| Imágenes              | [Dockerfile](../../Dockerfile), [`.dockerignore`](../../.dockerignore), [Nginx](../../config/nginx.spa.conf), [Compose](../../docker-compose.yml) | Targets de CI, contexto de build, fallback SPA, caché de assets y entorno local.                                             |
| Gobernanza de pruebas | [Registro de deuda](../../config/test-governance.json)                                                                                            | El validador conserva responsables, riesgos y vencimientos; restaurar el registro no crea ni prorroga excepciones.           |
| E2E                   | [Catálogo](../../e2e/suite-catalog.json)                                                                                                          | El runner, typecheck y CI mantienen la misma pertenencia, cuarentena y gates de las suites.                                  |
| Código sin uso        | [Knip](../../knip.json)                                                                                                                           | Conserva los entry points y el alcance del análisis del monorepo.                                                            |

## Ubicación de configuraciones

Las configuraciones de infraestructura sin descubrimiento automático, como
`config/nginx.spa.conf`, viven en `config/`. El Dockerfile, el filtro del workflow
de imágenes y sus pruebas apuntan a esa misma ruta. Los archivos convencionales
de Yarn, Turbo, Biome, TypeScript y Playwright permanecen en la raíz; moverlos
exigiría mantener argumentos o rutas adicionales en sus consumidores.

## Rspack y servidor de desarrollo

El compilador y la CLI usan Rspack 2.2.9; `@rspack/dev-server` 2.2.1 requiere
un compilador de la misma generación. Actualizar las declaraciones de los
workspaces, la plantilla y las resoluciones juntos: una resolución de Rspack 1
con un servidor 2 puede compilar sin errores y fallar en el navegador al iniciar
el cliente de hot reload (`log.setLogLevel`). La prueba del runtime verifica
el peer del servidor y la exportación que consume su cliente.

La configuración conserva `ModuleFederationPluginV1`, compatible con el host
Webpack del app-shell. Este plugin no necesita el runtime adicional de Module
Federation; actualizar el compilador no implica migrar ese protocolo.

## Orden de compilación de workspaces

Los consumidores de `@openmrs/esm-framework` mantienen su contrato de
`peerDependencies` para el host y declaran además `workspace:*` en
`devDependencies` para compilar y probar dentro del monorepo. El peer por sí solo
no establece el orden local de compilación observado con Turbo 2.11.
`workspace-build-order.test.js` comprueba el plan real de Turbo: los tipos y el
build del framework deben preceder al typecheck de cada consumidor. No se deben
compartir instalaciones entre worktrees ni depender de un `dist` de otra rama.

## Versiones compartidas en el navegador

Los peers de traducción siguen las versiones de runtime del monorepo:
`i18next 26` y `react-i18next 17`. El parche existente del app-shell usa las
versiones instaladas para esos singletons y para `react-router-dom`; las
resoluciones del shell evitan compilar copias de las generaciones anteriores.
Las bibliotecas `@openmrs/esm-*`, el app-shell, el CLI local `openmrs` y
`@openmrs/rspack-config` usan 10.0.0. Los dos paquetes de tooling conservan
CommonJS y Rspack 2 por los contratos del monorepo; upstream 10.0.0 usa ESM y
Rspack 1. El fork porta la espera de compilación inicial, validación de
import maps/rutas, SVG como fuente y compilación diferida del servidor local.
El SVG sigue siendo texto para el registro de iconos y pictogramas; los imports
con `?url` de Inicio y Herramientas offline emiten archivos para `<img src>`.
El servidor de desarrollo sirve los módulos desde
memoria como upstream 10.0.0; el build de producción sigue escribiendo en `dist`.

Los consumidores con un peer comodín del framework usan la versión exacta
instalada al generar Module Federation. El app-shell 10.0.0 conserva un build
Webpack controlado por el repositorio para generar el service worker clínico:
su configuración Rspack de npm no emite ese artefacto. No sustituir el contrato
por `requiredVersion: false` ni suprimir advertencias de consola.
Las pruebas de build verifican los rangos con el evaluador del runtime y
comprueban que los peers de los workspaces acepten las dependencias instaladas.

Las actualizaciones de dependencias deben alinear también las resoluciones
fijadas en la raíz. El shell y los módulos comparten i18next 26.4.7; Rspack,
Sass, DOMPurify y UUID mantienen las versiones de la actualización en sus
overrides. Una declaración nueva en un workspace no actualiza una resolución
que siga fijando la versión anterior.

El selector de fechas combina `react-aria-components` con los hooks de
`@react-aria/datepicker`. Ambos deben resolver la misma implementación de
`react-aria` y `react-stately`: sus hooks comparten estado interno por instancia
del módulo. Al actualizar estos paquetes, usar `yarn dedupe react-aria
react-stately @react-types/shared` para unificar las versiones compatibles del
lockfile y ejecutar las pruebas de `esm-styleguide/src/datepicker`. Dos copias
pueden compilar correctamente y fallar al renderizar los segmentos de fecha.

### React y su renderer

El conjunto validado utiliza React y ReactDOM 18, con ambos paquetes de tipos
compatibles. Dependabot agrupa sus actualizaciones de versión como `react-runtime`.
La migración a otra versión mayor requiere revisar el renderer, los tipos y los
hooks consumidores, compilar el framework y ejecutar las pruebas de tooling y
estilos en Chromium. El incidente [#1256](https://github.com/sihsalus/sihsalus-frontend/issues/1256)
registra el fallo de combinar React 19 con ReactDOM 18. Se mantienen las reglas
existentes para actualizaciones de seguridad.

## Parches temporales de dependencias

El app-shell 10.0.0 usa `html-webpack-plugin` 5.6.6. Para mostrar errores de
plantilla, el plugin carga `pretty-error`, que instala `renderkid` y
`domutils`. [Yarn resuelve las dependencias antes de aplicar parches](https://yarnpkg.com/features/patching).
El parche y la resolución local se complementan al instalar el plugin.

- Solo para `html-webpack-plugin`, la solicitud de `pretty-error` con rango
  `^4.0.0` se resuelve al [formateador local](../../packages/tooling/scripts/webpack-error-renderer/index.js)
  mediante [`portal:`](https://yarnpkg.com/protocol/portal). Así se evita que
  los permisos de la copia local cambien el identificador de `file:` en
  `yarn.lock`. El Dockerfile copia el paquete antes de instalar. Las imágenes
  `init` y `secure-init` ya incluyen su ubicación junto a los scripts de ensamblado.
- El parche de 5.6.6 usa la función `render`, conserva la ubicación cuando la
  traza la incluye y escapa el texto al generar HTML. La opción
  `showErrors: false` sigue ocultando el detalle.
- El plugin también pide `html-minifier-terser` para achicar `index.html`. Ninguna
  versión publicada corrige sus avisos (por ejemplo,
  [GHSA-fqqw-8w82-9whr](https://github.com/advisories/GHSA-fqqw-8w82-9whr)), así que
  la solicitud `^6.0.2` se resuelve a un [módulo local](../../packages/tooling/scripts/webpack-html-minifier/index.js)
  que deja la página como está.

Al actualizar el shell o el plugin, revisar ambas resoluciones, sus archivos
y la copia en el Dockerfile. Retirarlos cuando se adopte la [generación de HTML de OpenMRS](https://github.com/openmrs/openmrs-esm-core/pull/2042)
o el plugin [prescinda de ese formateador](https://github.com/jantimon/html-webpack-plugin/issues/1905).
Comprobar que `yarn why -R domutils` y `yarn why -R clean-css` sigan vacíos y ejecutar `yarn test:tooling`,
`yarn build`, `yarn assemble` y `yarn test:e2e:suite offline-local`.

`braces` 3.0.3 conserva el parche local para
[GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm):
limita a 100 la profundidad de patrones anidados. Al 5 de octubre de 2026,
3.0.3 sigue siendo la última versión publicada y el aviso no identifica una
versión corregida. Dependabot puede seguir mostrando la alerta porque el parche
Yarn conserva esa versión base. La excepción de auditoría no cierra ni descarta
la alerta en GitHub.

`http-cache-semantics` usa 4.3.0 con el guard local de `max-stale` conservado.
Los consumidores `make-fetch-happen` y `cacheable-request` aceptan esta versión
mediante sus rangos `^4.1.1` y `^4.2.0`. Upstream 4.3.0 corrige el manejo de
`Vary` y agrega el estado de la respuesta; el diff publicado no cambia
`max-stale`. Aunque el rango actualmente afectado por
[GHSA-ch52-4w7c-c8xp](https://github.com/advisories/GHSA-ch52-4w7c-c8xp) termina
en 4.2.0, eso no demuestra que 4.3.0 corrija esa lógica. El parche local impide que
`max-stale` reutilice respuestas que requieren revalidación por `Set-Cookie`,
`proxy-revalidate`, `no-cache` o una entrada no almacenable.

`yarn security:audit` ejecuta la auditoría completa de dependencias directas y
transitivas de severidad alta. Comprueba las resoluciones y el comportamiento
instalado de ambos parches. Solo acepta el aviso exacto de `braces` 3.0.3;
la excepción de `http-cache-semantics` 4.2.0 se retira. Cualquier otro aviso o
error de auditoría falla, incluido un hallazgo de `http-cache-semantics`.
Retirar los parches cuando existan versiones corregidas compatibles y las
pruebas confirmen su comportamiento. Mantener las regresiones de profundidad,
revalidación de caché y rechazo de hallazgos no revisados al actualizar.
El árbol actualizado conserva únicamente el rango `braces@npm:^3.0.3`;
se retiran el override y la expectativa del rango sin consumidores
`npm:~3.0.2`. El parche y las comprobaciones de comportamiento permanecen
activos, y un rango nuevo sigue requiriendo revisión explícita.

## Extracción de traducciones

`yarn extract-translations` utiliza `i18next-cli` 1.75.3, compatible con Node 24.
Las aplicaciones y el motor de formularios comparten
`packages/tooling/scripts/i18next.config.mjs`; conservan catálogos planos en
`translations/en.json` y `translations/es.json`. El shell asigna el namespace
al cargar cada aplicación. La extracción ignora tests y conserva valores
revisados, interpolaciones, plurales y claves dinámicas no detectables estáticamente.
No usar `--sync-primary` ni `--sync-all` como parte de una extracción rutinaria.

`esm-translations` conserva sus defaults tipados en `src/translations.ts` y usa
el visitante AST del CLI para extraerlos. Se retiran `i18next-parser`, el lexer
por expresiones regulares y la resolución de compatibilidad de `broccoli-plugin`.
Las pruebas ejecutan la CLI real sobre copias sintéticas y comprueban que los
catálogos mantengan el formato que consume el runtime.

## Cómo validar cambios a estos contratos

`yarn validate:workspaces` también comprueba que los módulos que importan
`fhirBaseUrl`, `useFhirFetchAll` o `useFhirPagination` del framework declaren
FHIR2 en `routes.json`. La verificación inspecciona imports TypeScript para no
confundir un servidor FHIR externo configurado por el módulo (como DYAKU) con
FHIR2 de OpenMRS. La lista de tareas declara FHIR2 porque lee `PlanDefinition`
para sus plantillas. Declarar la dependencia no valida por sí mismo los recursos
ni los permisos del backend en DEV/QLTY.

Ejecutar la instalación y los scripts según [desarrollo](README.md) y
[pruebas](testing.md). No se requieren overrides de `YARN_NODE_LINKER`,
`YARN_NM_MODE` ni `TURBO_ENV_MODE` para usar la configuración del repositorio.

Las pruebas existentes del catálogo, gobernanza, Nginx y contexto Docker deben
seguir activas. Una prueba de contrato del Dockerfile no sustituye construir
la imagen; un typecheck E2E tampoco ejecuta escenarios clínicos. No saltar el
runner, retirar aserciones ni desactivar controles para obtener un resultado
aprobado.

Registrar comandos, SHA, entorno, pruebas ejecutadas y caché según
[CONTRIBUTING](../../CONTRIBUTING.md#proportional-validation). La evidencia de
cada PR debe distinguir validación local, CI, imágenes y aceptación del ambiente.
Mantener pendientes los chequeos que todavía no se hayan ejecutado; una auditoría
de dependencias o CodeQL no demuestra ausencia de regresiones funcionales.
