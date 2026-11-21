# Pruebas end-to-end

[Documentación del proyecto](../docs/README.md) ·
[Pruebas y calidad](../docs/development/testing.md)

Playwright contra un OpenMRS desplegado y regresiones locales con servidor sintético. **Nunca contra producción ni con datos
reales**. Las suites `runnable` exigen datos sintéticos y cleanup verificado por
su gate. La suite `offline-local` usa exclusivamente un servidor loopback y no requiere credenciales. Las suites históricas permanecen `quarantined` precisamente porque su
aislamiento, cleanup o aceptación aún no están verificados y no deben ejecutarse.

## Catálogo y runner

El runner usa [suite-catalog.json](suite-catalog.json) como fuente única de
organización. Los cambios al catálogo deben conservar los contratos del runner,
el typecheck y CI. Esta reorganización no promueve ninguna suite.

Cada configuración Playwright y cada `*.spec.ts` deben pertenecer exactamente a
una de sus 14 suites. El contrato local falla si aparece una configuración o un
spec sin dueño, si hay solapamientos o si `typecheck`/`ci` dejan de coincidir con
la configuración real.

`runnable` significa que el runner permite iniciar la suite; no significa que
pueda ejecutarse sin las credenciales, datos sintéticos y ambiente coordinado
que exija su preflight. `quarantined` conserva el código como inventario, pero
lo rechaza de forma explícita hasta resolver la razón registrada en el catálogo.
La tabla refleja el catálogo; no sustituye el preflight ni acredita aceptación
clínica de las suites.

| ID                  | Configuración                                | Specs                         | Estado       | Gate | Typecheck | CI navegador |
| ------------------- | -------------------------------------------- | ----------------------------- | ------------ | ---- | --------- | ------------ |
| `billing`           | `e2e/billing/playwright.config.ts`           | `e2e/billing/specs`           | quarantined  | no   | no        | no           |
| `clinical`          | `playwright.config.ts`                       | `e2e/tests`                   | **runnable** | sí   | sí        | sí           |
| `clinical-recovery` | `e2e/clinical-recovery/playwright.config.ts` | `e2e/clinical-recovery/specs` | quarantined  | no   | sí        | no           |
| `cohort-builder`    | `e2e/cohort-builder/playwright.config.ts`    | `e2e/cohort-builder/specs`    | quarantined  | no   | sí        | no           |
| `dispensing`        | `e2e/dispensing/playwright.config.ts`        | `e2e/dispensing/specs`        | quarantined  | no   | no        | no           |
| `dyaku`             | `e2e/dyaku/playwright.config.ts`             | `e2e/dyaku/specs`             | quarantined  | no   | sí        | no           |
| `fast-data-entry`   | `e2e/fast-data-entry/playwright.config.ts`   | `e2e/fast-data-entry/specs`   | quarantined  | no   | no        | no           |
| `form-builder`      | `e2e/form-builder/playwright.config.ts`      | `e2e/form-builder/specs`      | quarantined  | no   | no        | no           |
| `laboratory`        | `e2e/laboratory/playwright.config.ts`        | `e2e/laboratory/specs`        | **runnable** | sí   | sí        | no           |
| `offline-laptop`    | `e2e/offline-laptop/playwright.config.ts`    | `e2e/offline-laptop/specs`    | **runnable** | sí   | sí        | no           |
| `offline-local`     | `e2e/offline-local/playwright.config.ts`     | `e2e/offline-local/specs`     | **runnable** | sí   | sí        | no           |
| `patient-imaging`   | `e2e/patient-imaging/playwright.config.ts`   | `e2e/patient-imaging/specs`   | quarantined  | no   | sí        | no           |
| `stock-management`  | `e2e/stock-management/playwright.config.ts`  | `e2e/stock-management/specs`  | quarantined  | no   | sí        | no           |
| `user-onboarding`   | `e2e/user-onboarding/playwright.config.ts`   | `e2e/user-onboarding/specs`   | quarantined  | no   | sí        | no           |

Los scripts de verificación en `e2e/scripts/` y las capturas en
`e2e/screenshots/` no son suites Playwright y no pertenecen al catálogo.

La nueva [recuperación clínica](clinical-recovery/README.md) conserva propuestas
de firma de órdenes y notificaciones en cuarentena. El runner, su global setup,
los hooks y la función de notificaciones bloquean su ejecución; no hay un bypass
por variable de ambiente. Sus specs TypeScript tienen cobertura de tipos, pero
el prototipo de notificaciones en JavaScript solo tiene comprobación sintáctica
y pruebas del bloqueo, no validación clínica. No se promueve ninguna suite ni
se agrega a CI de navegador.

Usar los comandos del runner; no invocar Playwright directamente para eludir
los controles de catálogo, cuarentena o preflight.

```sh
# Suites ejecutables por ID; los argumentos restantes pasan a Playwright
yarn test:e2e:suite clinical --project=desktop
yarn test:e2e:suite laboratory --headed

# Worker y cola reales en Chromium con servidor local sintético
yarn test:e2e:suite offline-local

# Gate opt-in de navegador/laptop offline contra DEV/QLTY
yarn test:e2e:suite offline-laptop --project="Microsoft Edge Stable" --headed

# Contratos unitarios fail-closed del gate, sin tocar backend
yarn test:e2e:offline-laptop:unit

# Contratos locales que corren en cada PR (typecheck + preflight unitario)
yarn test:e2e:contracts

# Contrato del catálogo y del runner, sin navegador ni backend
yarn test:e2e:catalog
```

El runner usa el config asociado al ID y lanza Playwright sin shell. Rechaza
IDs desconocidos, suites en cuarentena y argumentos `-c`, `--config` o
`--config=…`; por tanto, un argumento reenviado no puede sustituir la
configuración aprobada. No existe un `test:e2e:all`: promover una suite exige
resolver su razón de cuarentena y actualizar catálogo, typecheck y CI de forma
explícita.

En CI (`.github/workflows/e2e.yml`) los contratos locales corren en cada PR. La
suite clínica de navegador corre **solo** en PRs con la etiqueta `e2e` o por
`workflow_dispatch`, y exige 7 variables/secretos (preflight que falla si falta
alguna). Un gate que solo corre cuando alguien se acuerda no protege de nada:
si tocas flujos clínicos, pon la etiqueta.

Laboratorio permanece ejecutable localmente con supervisión y typecheck, pero
se retira temporalmente de la matriz de navegador en CI: su preflight rechaza
CI mientras no exista retención privada y recuperable de sus journals. Los
contratos locales siguen corriendo en cada PR. Para reponerlo en la matriz,
primero debe existir esa retención y una recuperación verificada; consultar
[sus requisitos](laboratory/README.md).

El preflight exige `E2E_GATE_TARGET=DEV|QLTY`, comprueba que el backend sea el
origen HTTPS exacto del ambiente elegido y solo permite que el SPA sea ese mismo
origen o un servidor loopback. Producción y hosts parecidos quedan rechazados.
En CI el SPA siempre se ensambla desde el SHA bajo prueba y se sirve en loopback;
no se valida por accidente una versión anterior desplegada.
Las pruebas de RENIEC eligen el contrato mediante el `spaEnv` efectivo del
navegador: `development` permite las identidades sintéticas y `production`
debe rechazarlas, incluso al servirse en loopback. Un entorno ausente o
desconocido falla; el hostname no determina el modo del artefacto.
Solo esos dos contratos RENIEC bloquean service workers e interceptan las
búsquedas locales exactas de paciente y persona por el documento sintético,
con respuestas vacías y comprobación de ambas peticiones. No consultan
identidades locales de DEV/QLTY ni simulan la implementación RENIEC: esta sigue
ejecutándose con el `spaEnv` real. Las escrituras, búsquedas inesperadas y
solicitudes externas se bloquean y hacen fallar el contrato. La única excepción
es el POST de presencia `/_sihsalus/clinical-activity`, que se responde localmente
con 204 sin reenviarlo: exige el origen exacto del SPA, URL sin query ni fragmento,
cuerpo vacío y ausencia de autorización, cookies y referente comprobada mediante
`allHeaders()`. Cualquier desviación sigue bloqueada. Su contador separado
`clinicalActivityHeartbeats` no exige una cantidad fija; las dos búsquedas y cero
peticiones bloqueadas siguen siendo obligatorios. Estos casos no acreditan la
señal de presencia del gateway, una integración RENIEC ni la búsqueda local
contra el backend.
Antes de crear workers también comprueba que ambos pacientes estén activos y
marcados como sintéticos, que la ubicación y el proveedor clínico estén activos,
y que `E2E_PATIENT_UUID` tenga exactamente una visita preparada activa. El
preflight no imprime el cuerpo del paciente en los logs.
Los tres preflights remotos (base, clínico y laboratorio) comparten el cierre del
contexto y el aislamiento de errores. Conservan únicamente mensajes de validación
creados internamente; los fallos de transporte, JSON y respuestas malformadas
reportan ámbito y etapa fija (`LOCATION`, `SESSION`, `PATIENT`, `VISIT` o metadatos
de laboratorio), sin IDs, URL, headers, cuerpos ni causas externas. Por ejemplo,
`CLINICAL_LOCATION_REQUEST_FAILED` identifica un fallo de lectura de ubicación.
Los errores de creación y cierre usan `CONTEXT_CREATE_FAILED` y
`CONTEXT_DISPOSE_FAILED`; si el cierre también falla, su código se añade al error
principal. Esto no modifica los timeouts ni los requisitos clínicos.

La suite de laboratorio valida el mismo target, ubicación y proveedor, pero no
exige los dos pacientes reservados de la suite clínica: sus fixtures existentes
crean un paciente sintético por prueba. Su estado de autenticación usa una ruta
absoluta dentro de `e2e/laboratory/`, independientemente del directorio desde el
que se lance el runner. Esta separación no habilita aprovisionamiento automático
en la suite clínica ni cambia los secretos/variables requeridos por CI.

`test:e2e:unit` descubre las pruebas unitarias de `e2e/utils/`, incluidas las de
configuración tardía y los contratos de selectores del laboratorio. No ejecuta
specs Playwright ni se conecta al backend.

## Cobertura activa

| Flujo                     | Evidencia E2E obligatoria                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| Acceso                    | Login interactivo, sesión autenticada, shell, importmap, rutas y navegación                 |
| Consulta Externa          | Ocho pestañas, antecedentes antes de anamnesis, historiales, resultados y consultas previas |
| Diagnóstico / plan        | Búsqueda de K71.0, retiro y reemplazo del principal e indicaciones no farmacológicas        |
| Catálogos de órdenes      | Presentación ordenable de ácido ursodesoxicólico y agregado acumulativo de TGP + TGO        |
| Contratos del ambiente    | Pacientes sintéticos, visita activa, proveedor, privilegios, SIS, CIE-10 y medicamento      |
| Laboratorio               | Visualización de solicitud, recojo, registro de resultado, finalización y rechazo           |
| Otros módulos principales | Admisión, citas, registro Perú, interconsultas, odontograma y accesibilidad básica          |

Todavía no son gates E2E: interoperabilidad FUA/HIS con MINSA, NetLab, una
consulta ambulatoria completa persistida y recargada, PDFs revisados visualmente,
ni la matriz negativa de roles de solo lectura. Esos casos necesitan servicios
externos o fixtures aislados adicionales; no deben simularse como si validaran
una integración real.

## Gate de laptops offline

`e2e/offline-laptop` es una suite modular separada y deliberadamente no forma
parte de `yarn test:e2e:suite clinical`: crea y anula datos sintéticos y requiere un DEV o QLTY
coordinado, metadatos aprobados y Chrome/Edge instalados. Al invocarla, el
preflight falla si falta configuración, si el target y el origen no coinciden
exactamente con la allowlist HTTPS de DEV/QLTY o si el SHA desplegado no
coincide; los checks de service worker, cola, sincronización y unicidad backend
tampoco tienen reintentos ni ramas que conviertan el fallo en éxito. Solo cubre
el chart cacheado de un paciente existente y una visita offline cerrada; no
cubre registro offline, formularios, signos vitales ni órdenes. La preparación
por equipo y los criterios de evidencia están en el
[runbook de aceptación offline](../docs/runbooks/offline-laptop-acceptance.md).

La suite `offline-local` comprueba recarga, aislamiento por propietario, limpieza y
recuperación tras perder una respuesta de escritura. Usa el worker compilado y la
cola real, con adaptadores sintéticos de registro, formularios, signos vitales y
triaje. No valida las pantallas ni la persistencia clínica en OpenMRS; esa
aceptación requiere la matriz DEV/QLTY del runbook.

`yarn typecheck:e2e` y el servidor de `offline-local` preparan sus dependencias
mediante `yarn build:e2e:offline-local`. Este comando usa el grafo de Turborepo
para compilar `@openmrs/esm-offline` y sus dependencias antes de consumir sus
exports y declaraciones de tipos. Esta preparación evita depender de builds
manuales anteriores; un fallo detiene el chequeo o el arranque del navegador.
La instalación está documentada en [desarrollo](../docs/development/README.md).

## Cobertura de typecheck

`e2e/tsconfig.json` incluye la suite principal, `utils/` y las suites modulares
marcadas con `typecheck: true` en el catálogo. El contrato verifica ambas
fuentes. Están **fuera** las que aún acumulan errores de tipos:

| Suite excluida    | Errores | Naturaleza                                                                                                                                                                                                                             |
| ----------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `form-builder`    | 53      | `string \| undefined` de variables de entorno, objetos posiblemente indefinidos                                                                                                                                                        |
| `billing`         | 35      | igual que arriba                                                                                                                                                                                                                       |
| `dispensing`      | 13      | importa `Order`/`Visit`/`OpenmrsResource` desde `@openmrs/esm-framework`, que no los reexporta; tampoco están en el entry point público de `esm-emr-api`/`esm-api`. Requiere definir los tipos localmente, como hace `patient-imaging` |
| `fast-data-entry` | 7       | igual                                                                                                                                                                                                                                  |
| `screenshots`     | 4       | igual                                                                                                                                                                                                                                  |

Estos recuentos provienen del inventario previo medido con `tsc` sobre todo
`e2e/**`; no se recalcularon al reorganizar la documentación. Al arreglar una suite, hay que agregarla al
`include` de `e2e/tsconfig.json` y cambiar su bandera `typecheck` en el catálogo;
el contrato impide que ambas fuentes diverjan en silencio.

## Trampas verificadas en este repositorio

- **El service worker evade `page.route()`.** El SPA sirve sus peticiones por el
  service worker, así que la interceptación de Playwright no se aplica y la
  petición llega al servidor de verdad. Si un spec mockea red, necesita
  `test.use({ serviceWorkers: 'block' })` (ver `odontogram-save.spec.ts`). Sin
  eso, el test pasa "verde" mientras crea datos reales en el ambiente.
- **Las rutas del SPA son relativas al `baseURL`.** `page.goto('patient/…')`, no
  `page.goto('/patient/…')`: la barra inicial descarta `/openmrs/spa` y da 404.
- **Los selectores amplios pescan el chrome de la aplicación.** El navbar tiene
  "Agregar paciente" y el banner del paciente "Registrar signos vitales"; un
  `getByRole('button', { name: /Agregar|Registrar/i })` sin ancla encuentra esos
  antes que el del widget. Anclar con `getByRole('main')` o con el contenedor.
  En registro, los títulos también aparecen en la navegación lateral oculta en
  móvil: comprobar el `heading` del panel con `expect(...).toBeVisible()` para
  conservar la espera automática y exigir el contenido real.
- **La UI evoluciona más rápido que los specs.** Antes de dar por bueno un
  fallo, comparar contra `routes.registry.json` del ambiente desplegado: la ruta
  del odontograma pasó de `Odontograma` a `atencion-odontologica` y el spec
  quedó fósil por meses.

## Datos de prueba

El [contrato de fixtures sintéticos](../docs/development/synthetic-fixtures.md)
documenta el aprovisionamiento supervisado, el journal privado y la recuperación
de cleanup parcial. Su nueva ubicación conserva los requisitos de autorización.

Los dos specs mutantes de interconsultas usan el [fixture nativo supervisado](NATIVE_SYNTHETIC_FIXTURES.md):
un paciente/visita y journal privado por intento, con cleanup por pertenencia.
Exigen `E2E_NATIVE_SUPERVISED_TARGET` y rechazan CI antes de sus escrituras mientras
no exista retención privada duradera. Los otros doce specs siguen seleccionables
en CI; el gate completo de navegador queda bloqueado por esos dos casos.

Los demás specs que necesitan un paciente lo reciben por `E2E_PATIENT_UUID`
(`E2E_APPOINTMENTS_PATIENT_UUID` para citas) y los validan en `beforeAll`, después
del preflight, antes de usar un paciente. Así se pueden listar los specs sin
credenciales ni pacientes; listar no ejecuta ni valida el flujo. Ambos UUID
siguen siendo obligatorios al ejecutar la suite y deben identificar pacientes
reservados cuyo nombre o identificador
contenga el token independiente `E2E` o `SYNTHETIC`; el primero debe tener una
sola visita activa. Es deliberado: mejor un error claro que una corrida que no
prueba nada o que toque por accidente una historia no sintética.

La aceptación del ácido ursodesoxicólico se mantiene: no se sustituye por otro
medicamento disponible para hacer pasar el gate. La firma de nuevas órdenes y
el aprovisionamiento/cleanup recuperable se revisan por separado. Solo los dos
specs de interconsultas activan el fixture supervisado descrito arriba. Los recursos
parciales de fixtures deben tener un journal privado, validación de pertenencia y
recuperación antes de
promover un nuevo harness mutante.

El preparador recuperable `SyntheticFixtures` exige los privilegios configurados
para crear y anular recursos. También reconoce el rol core `System Developer`
activo, verificado mediante una lectura del usuario exacto de la sesión antes
de cada operación: OpenMRS concede todos los privilegios a ese rol, aunque
`getPrivileges()` solo enumera concesiones explícitas
([contrato `User` de OpenMRS](https://github.com/openmrs/openmrs-core/blob/2.8.9/api/src/main/java/org/openmrs/User.java)).
Los alias de frontend, etiquetas de presentación, roles retirados o metadatos
incompletos no sustituyen los permisos. Si se revocan, el preparador detiene
también el cleanup y conserva su journal privado.
AC05 reutiliza el mismo cálculo de permisos efectivos después de verificar el
usuario activo exacto de la sesión; no modifica roles ni concede privilegios.

El smoke de consola conserva su criterio de fallo, incluidos los 404. Si falla,
informa cantidad de errores y metadatos HTTP (método, estado y URL sanitizada),
sin mensajes crudos, query, credenciales, headers ni cuerpos. Solo conserva
prefijos y recursos REST/FHIR conocidos; los segmentos posteriores o desconocidos
se redactan, incluidos identificadores opacos y recursos anidados. Para assets
planos del SPA conserva únicamente nombres fijos conocidos o el patrón emitido
de módulo/chunk con hash. También identifica exclusivamente la ruta de
infraestructura `/_sihsalus/clinical-activity`, sin conservar sufijos ni parámetros.
Las rutas ambiguas se ocultan completamente.

Los dos pacientes reservados configurados en Actions son fixtures persistentes:
se conservan para las siguientes corridas y se retiran mediante su journal
privado cuando se sustituyan las variables. No forman parte del cleanup de una
corrida; cada prueba sigue siendo responsable de anular sus propios recursos.

Al crear datos desde un script, anularlos al terminar. Ojo: `DELETE
/ws/rest/v1/patient/{uuid}` responde **200 sin anular nada** si no se pasa
`?reason=`; con `reason` responde 204 y sí anula.

## Revisión visual de CRED y Gestantes

El job `build` abre ambos selectores sobre la SPA ensamblada en Chromium con
pacientes sintéticos, en español, a 375, 768, 1024, 1280 y 1440 px. Comprueba
el acceso con clics, las acciones visibles, el ancho del formulario y la
recuperación de la lista después de una búsqueda sin coincidencias. Guarda
las diez capturas en el artefacto `clinical-selectors-responsive`.

Para repetir la prueba sobre una compilación local actualizada:

```sh
yarn playwright install --only-shell chromium
node e2e/visual/clinical-selectors.mjs
```

Antes de dar por terminado un cambio visual en estos selectores, entrega solo
los diez PNG a una segunda IA para que los revise sin ver el diff. Revisa sus
hallazgos y repite la captura y la revisión de las vistas que cambien.
