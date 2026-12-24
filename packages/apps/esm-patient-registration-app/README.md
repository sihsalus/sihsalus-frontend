# esm-patient-registration-app

App para crear y editar datos de filiación, identificadores y atributos administrativos del paciente.

## Financiador y acreditación

El registro usa el catálogo canónico `Tipo de seguro` de `sihsalus-content#163`. El concepto
`Particular / Sin seguro`, presentado como `Autofinanciamiento`, es
`cc72568e-d0d9-46a8-a618-91f0d679f518`; no debe sustituirse por conceptos `Particular` de formularios
clínicos legacy.

Contrato de datos de la persona:

| Financiador        | Datos que se conservan                                                   |
| ------------------ | ------------------------------------------------------------------------ |
| SIS                | financiador, código, estado/fecha/método de acreditación y datos SETISIS |
| Otra IAFAS         | financiador y póliza; puede conservar acreditación genérica SITEDS       |
| Autofinanciamiento | solo financiador                                                         |
| Sin financiador    | ningún dato dependiente de cobertura                                     |

Al cambiar realmente de financiador se reemplaza la cobertura de forma atómica: primero se limpian el
código, la acreditación y los datos específicos del anterior y después se escribe la nueva selección o
el resultado compuesto de SETISIS/SITEDS. Así no se reinterpreta, por ejemplo, un código SIS como póliza
EsSalud, y una verificación recién aplicada se conserva aunque alguno de sus valores coincida con el
anterior. Volver a SIS comienza explícitamente en `No consultada` hasta registrar una verificación. Abrir y
guardar un paciente EsSalud/EPS sin cambiar su financiador conserva los atributos genéricos provenientes
de SITEDS. La UI oculta los controles incompatibles y el armado del payload aplica el mismo contrato como
segunda defensa; al editar un paciente autofinanciado también se eliminan los valores incompatibles que
ya estuvieran persistidos.

El financiador continúa siendo opcional mientras Producto no apruebe la obligatoriedad y el tratamiento
de los casos sin cobertura. La consulta real a SETISIS/IAFAS y la derivación a Caja tampoco forman parte
de este contrato frontend.

### Guardado de la verificación SIS

Los controles de estado, producto y EESS usan los atributos del formulario principal. Seleccionar un resultado
no escribe en el backend: se guarda junto con el paciente, sin un botón adicional de aplicación. Una nueva
verificación requiere un resultado explícito y un producto del catálogo cargado; la validación bloquea el
guardado si faltan y conserva la entrada para corregirla. Si el catálogo no está disponible, se informa y
se bloquea la nueva verificación.

Al editar se muestran el estado, producto y EESS existentes. Abrir y guardar sin cambios conserva fecha,
método y valores históricos, incluidos productos que ya no aparecen en el catálogo. Corregir producto o EESS
no renueva la evidencia de acreditación. Seleccionar un resultado manual registra una nueva fecha y método
`manual-web`, incluso al reconfirmar el mismo estado seleccionado; completar un resultado automático conserva
su fecha y método. Sin conexión, una nueva
verificación queda pendiente y no permite declarar cobertura vigente.

Regresión local del flujo y del payload nativo:

```sh
yarn workspace @sihsalus/esm-patient-registration-app test src/patient-registration/field/external-lookup/sis-lookup-field.component.test.tsx
```

La aceptación en QLTY requiere el frontend candidato y un paciente sintético: con `admision`, guardar un
resultado, comprobar los atributos por REST y reabrir la edición; repetir con producto faltante, otro estado,
una verificación histórica sin cambios y cambio de financiador. Verificar el reintento tras un rechazo y la
limpieza de los datos sintéticos. Las pruebas locales del payload no sustituyen ese flujo contra el backend.

## Etnia: código MINSA y sinónimos

El campo Perú `ethnicity` conserva el UUID del concepto como valor del atributo. Su
`answerConceptCodeSource: 'MINSA-ETNIAS'` obtiene el código de mappings nativos activos
`SAME-AS` de esa fuente. El ID interno de OCL/OpenMRS y la posición en el catálogo no
son códigos MINSA. No se mantiene una tabla de equivalencias en el frontend.

La búsqueda admite el nombre y los nombres alternativos activos, sin distinguir tildes
ni mayúsculas. Una consulta numérica exige coincidencia exacta con el código oficial,
incluidos sus ceros iniciales. Al seleccionar se muestra `código - nombre` y se guarda
el UUID; escribir un código desconocido no selecciona una etnia. Otros campos conservan
su búsqueda actual salvo que configuren explícitamente `answerConceptCodeSource`.

Si falta un mapping o existen varios códigos oficiales para un concepto, se informa
al seleccionar esa opción y se conserva su UUID histórico. No se infiere ni se elige
un código arbitrario. Los catálogos antiguos siguen siendo seleccionables por nombre.
Los permisos de lectura del catálogo y la validación de pertenencia siguen vigentes.

La metadata corresponde a `sihsalus-content` 1.25.41 (PR #277) y a la fuente nativa
`MINSA-ETNIAS`; actualizar el frontend por sí solo no incorpora esos mappings al backend.
Para la aceptación de sihsalus/sihsalus#400 en DEV/QLTY: comprobar la versión de content,
buscar `2`/`Aimara`, comprobar `Aimara`, buscar `Aguáruna` y comprobar `Awajún`, rechazar un código inexistente
y reabrir un paciente sintético con una etnia histórica. Verificar por REST que se
conserva el UUID al guardar; comprobar los avisos de catálogo incompleto/ambiguo en
pruebas controladas y limpiar los recursos sintéticos. Registrar por separado el SHA
frontend y la versión de content del ambiente.

## Al guardar

El aviso final muestra el nombre y el número de historia clínica, y ofrece registrar a otro paciente. Después se abre `links.submitButton`, que por defecto es la historia. Quien no tiene `app:hoja.clinica`, como el rol `Admision`, no puede abrirla: llega al paciente en la búsqueda, desde donde sigue con la visita, la cita o los datos (`src/patient-registration/patient-links.ts`).

## Pacientes no identificados o incapaces de comunicarse

El registro debe permitir crear un paciente aunque no exista DNI, nombre legal confirmado, teléfono, dirección o fecha exacta de nacimiento. Hay dos situaciones distintas:

- **Sin documento, con nombre conocido.** En `Tipo de documento` se elige `Sin documento`. El paciente queda solo con su número de historia clínica (NTS 139-MINSA, 4.2.23), con tipo de documento y verificación `Sin documento` y `Estado de Identificación en Admisión` parcial.
- **No identificado.** Al responder `No` en la pregunta por el nombre, `Estado de Identificación en Admisión` queda pendiente. La dirección deja de ser obligatoria y el responsable pasa a serlo.

`sihsalus-content` calcula sus alertas (`Paciente no identificado`, `Datos de identidad pendientes`, `Requiere responsable`) con ese mismo atributo, `787f1ea9-1792-45e5-9076-699b1a0638cb`. Se configura en `fieldConfigurations.name` con `unidentifiedPatientAttributeTypeUuid` y `unidentifiedPatientAttributeValue`. El tipo anterior, `8b56eac7-…`, ya no existe en `sihsalus-content`: enviarlo hace fallar todo el registro. Al presentar el documento, el estado pasa a confirmado.

Cuando el paciente no está identificado, el formulario pregunta quién lo trajo (`Tipo de Informante o Responsable al Ingreso`, `0f2f2f40-c978-491f-8931-8febaafeec84`):

- **Un familiar o acompañante:** hay que elegirlo o registrarlo, con su vínculo, su sexo y su edad.
- **La PNP, el SAMU, personal de salud, una institución, la fiscalía o nadie:** no se pide una persona. La alerta `Requiere responsable` de `sihsalus-content` sigue en la historia hasta que se registre a una.

## Responsable del paciente

- **Menores de edad:** el responsable es obligatorio, y también el documento de la madre, del padre o del apoderado (NTS 139-MINSA, 4.2.1). Quien no lo tiene se registra como `Sin documento`.
- **Edad:** la madre y el padre pueden ser menores de edad, porque la NTS 139 no pone un límite y la NTS 238-MINSA (6.9.1) sigue a los hijos de padres adolescentes. Por debajo de 10 años se asume un error al escribir. Cualquier otro responsable debe ser mayor de edad.
- **Elección:** si solo una persona puede ser responsable, queda marcada. Se puede desmarcar.
- **Búsqueda:** por nombre o número de documento. Los resultados muestran la edad y el documento, para distinguir a quienes se llaman igual. Al registrar a alguien nuevo, el número también se busca para no duplicarlo.
- **Al registrar al paciente:** los datos completos de una persona nueva se guardan aunque no se haya pulsado `Guardar acompañante o responsable`. Si falta algo, el registro se detiene y lo indica.

Modelo de persistencia:

- El responsable se registra como `Person` de OpenMRS y se vincula al paciente con `Relationship`.
- No se crea `Patient`, identificador ni historia clínica para el responsable solo por acompañar o representar al paciente.
- La sección Perú `Acompañante o responsable` no muestra ni valida los atributos textuales históricos `Nombre/Edad/Parentesco del acompañante`; el flujo operativo usa solo la relación estructurada.
- Para evitar personas huérfanas, el frontend exige seleccionar el tipo de relación y crea la `Person` del responsable recién al enviar el registro, junto con su `Relationship`.

Identidad documental y promoción (implementado):

- `sihsalus-content` ya define los `PersonAttributeType` de documento civil (tipo, número, estado/fuente/fecha de verificación); los UUIDs viven en `src/patient-registration/identity/identity-documents.ts`.
- La sección 1 (`Buscar/validar identidad`) busca primero en base local: paciente por `PatientIdentifier` y persona por atributo documental; RENIEC (mock hasta que se despliegue el OMOD identitylookup) solo aplica a DNI y solo si no hay coincidencias locales.
- La búsqueda local se hace sola al completar el número, porque la NTS 139-MINSA (5.3.1.1) pide buscar antes de abrir una historia. RENIEC se consulta únicamente con el botón.
- Al completar nombre y apellido se avisa si hay pacientes parecidos: mismo primer nombre y primer apellido, con fecha de nacimiento similar o, si no se conoce, el mismo segundo apellido. El aviso no bloquea el registro.
- Si el documento pertenece a una `Person` no paciente, el formulario ofrece `Registrar como paciente`: la promoción reutiliza el mismo UUID (`POST /patient` con `person: "<uuid>"`), crea la HC autogenerada y convierte el documento primario en `PatientIdentifier`. También se puede entrar con `patient-registration?promotePerson=<uuid>`.
- El frontend verifica antes de promover que la persona no sea ya paciente: el backend acepta promociones repetidas y duplica identificadores en silencio.
- La promoción está bloqueada offline.
- Al validar por RENIEC, bloquear edición en UI de documento y datos demográficos salvo corrección autorizada (pendiente del OMOD).
- No guardar documentos de responsables como `PatientIdentifier` hasta que sean pacientes.

Para el análisis completo de identidad documental, RENIEC/SIS, promoción de `Person` a `Patient`, búsqueda de responsables y casos de proveedores/doctores como `Person`, ver [responsible-person-identity-and-promotion.md](./docs/responsible-person-identity-and-promotion.md).

## Edad aproximada

La edad aproximada admite solo años, solo meses (0 a 11), o ambos. Un campo vacío
equivale a cero únicamente cuando el otro está informado; ambos vacíos requieren
completar la edad. Al cambiar o borrar valores se recalcula la fecha de nacimiento
y se conserva `birthdateEstimated: true` en el payload. Una edad expresada solo
en meses mantiene la exigencia de responsable para menores.

Un familiar menor puede conservarse como vínculo, pero no seleccionarse como responsable,
independientemente de la edad del paciente. Una asignación inválida existente puede desmarcarse
para corregirla. Al validar al responsable se prioriza su fecha de nacimiento sobre una edad
numérica contradictoria; la búsqueda online exige datos frescos y la búsqueda offline conserva
su estrategia existente. Los errores de vínculos se traducen antes de mostrarse.

## Identificadores temporales

El identificador temporal debe generarse con el tipo/fuente configurada de OpenMRS/IdGen. No debe construirse en frontend con lógica ad hoc. Cuando luego aparece DNI u otro documento civil, se agrega como identificador adicional y se actualiza el estado de identificación; no se elimina automáticamente el código temporal porque sirve para reconciliación y auditoría.

La afiliación temporal SIS `E-########` es una excepción de procedencia, no de formato: el frontend tampoco la
genera. El operador transcribe el código que SIASIS acaba de emitir o consultar y ejecuta una única confirmación
explícita. Antes de aplicarla, el registro hace una búsqueda local fresca con el UUID exacto del tipo de identificador;
si no hay duplicado ni cobertura incompatible, guarda financiador SIS, el mismo código E, estado `Vigente`, fecha/hora
estable y método controlado `siasis-adt`. Escribir el código por sí solo no acredita al paciente. Tampoco se infiere
cobertura desde códigos existentes, hidratados/importados, autogenerados ni sin conexión. Un código E realmente nuevo
agregado durante una edición administrativa sí puede recorrer la misma confirmación explícita.

Para reconocer una acreditación ya registrada se exige el mismo `E-########` canónico, estado `Vigente`, fecha/hora
ISO válida y un método SIS conocido (`manual-web`, `setisis` o `siasis-adt`). Dígitos sueltos, prefijos alternativos,
`siteds`, procedencia desconocida o un bundle incompleto quedan en revisión; nunca se convierten ni renuevan su fecha.
Al reabrir un paciente, un bundle persistido con `siasis-adt` solo conserva esa atestación si permanece intacto:
financiador SIS, E canónico igual al identificador tipado, estado `Vigente` y timestamp ISO original. Los residuos o
cambios parciales exigen revisión; sí se permite reemplazarlo atómicamente por otro financiador limpio, por SIS `No
consultada` sin método/fecha residual (aunque conserve un código no acreditado coherente) o por una nueva verificación
completa de un flujo conocido, incluso si su resultado es `No vigente` o `Pendiente`.

## Residencia, nacimiento y contacto

El registro Perú muestra residencia, lugar de nacimiento y teléfono en una sola sección visual: `Residencia, nacimiento y contacto`.

Contrato canónico de campos territoriales:

| Campo OpenMRS    | Significado en SIH Salus                 |
| ---------------- | ---------------------------------------- |
| `country`        | País                                     |
| `address1`       | Departamento                             |
| `stateProvince`  | Provincia                                |
| `countyDistrict` | Distrito                                 |
| `cityVillage`    | Centro poblado                           |
| `address4`       | Dirección                                |
| `address13`      | Path jerárquico interno                  |
| `address14`      | Código UBIGEO interno                    |
| `address15`      | Marca interna de dirección de nacimiento |

FHIR proyecta `stateProvince` como `state`, `countyDistrict` como `district` y `cityVillage` como `city`; los campos `address*` se reciben como extensiones. Las vistas deben traducir esos alias sin reinterpretar ni mover sus valores.

La terminología sigue la [consulta oficial de centros poblados del INEI](https://www.gob.pe/24116-consultar-informacion-sobre-centros-poblados): departamento, provincia, distrito y centro poblado. Para Santa Clotilde, la referencia territorial es Loreto / Maynas / Napo / Santa Clotilde, según la [ficha distrital de Napo de SINIA/MINAM](https://sinia.minam.gob.pe/mapas/mapa-distrito-napo-2023).

La persistencia sigue separada:

- La residencia se guarda en `person.addresses` como dirección preferida (`preferred: true`) usando la plantilla de dirección activa del backend.
- El barrio se guarda como atributo de persona codificado `4a182c6e-9a19-4db8-8042-4bbf3b4308c2`, con respuestas del set `0fd3e744-6d2c-4cb3-9b7e-1f88899635d9`; no se duplica en `address3`.
- El lugar de nacimiento se guarda como una segunda dirección no preferida (`preferred: false`) dentro de `person.addresses`.
- Cuando el usuario selecciona una entrada del Address Hierarchy, el `userGeneratedId` del último nivel seleccionado se guarda por detrás como UBIGEO en `address14`. El path validado seleccionado se guarda en `address13` con separador técnico `|` (`PERU|UCAYALI|ATALAYA|RAYMONDI|AGUAJAL`) para detectar cambios manuales sin depender del texto visible. Estos campos no deben agregarse al template visible de dirección en `sihsalus-content`.
- La dirección de nacimiento se identifica con la marca interna `address15 = SIHSALUS_BIRTH_ADDRESS`. `address15` no debe agregarse al template visible de dirección en `sihsalus-content`; se usa solo para distinguir el tipo de dirección al hidratar edición/FHIR.
- No hay fallback textual de `Lugar de Nacimiento`. Ese `PersonAttributeType` debe estar retirado en `sihsalus-content`.
- El teléfono/celular se guarda como atributo de persona `14d4f066-15f5-102d-96e4-000c29c2a5d7` y también se mapea a `telecom` en el modelo FHIR/offline.

Validaciones locales:

- El teléfono es opcional, pero si se ingresa debe tener formato telefónico. Se bloquean letras y notación científica como `e100`.
- El lugar de nacimiento estructurado es opcional y reutiliza la jerarquía de direcciones del backend. No aplica defaults automáticos de residencia para evitar guardar un nacimiento falso cuando el usuario no completa la subsección.
- La búsqueda rápida de dirección permite buscar por texto y por UBIGEO. Para códigos UBIGEO usa `userGeneratedIdForParent` del módulo Address Hierarchy y soporta códigos puros (`2502010191`) o tokens de importación (`AGUAJAL%2502010191`).
- Las validaciones se aplican en el input y en el schema global de submit para cubrir flujo online, offline y tests.

Validación contra backend:

```bash
source .env
curl -fsS -u "$E2E_USER_ADMIN_USERNAME:$E2E_USER_ADMIN_PASSWORD" \
  "$E2E_API_BASE_URL/ws/rest/v1/personattributetype/14d4f066-15f5-102d-96e4-000c29c2a5d7?v=full"

curl -fsS -u "$E2E_USER_ADMIN_USERNAME:$E2E_USER_ADMIN_PASSWORD" \
  "$E2E_API_BASE_URL/ws/rest/v1/systemsetting?q=layout.address.format&v=full"
```

## Carga masiva única de pacientes

La ruta administrativa `patient-import` no es un flujo ordinario de admisión. Permanece desactivada por defecto y
solo puede habilitarse para una ventana aprobada con el SHA-256 exacto del Excel, SHA completo del frontend, origen,
UUID del operador, UUID de la ubicación de sesión, vencimiento UTC y el significado explícito de `DOMICILIO`
(`address4` para dirección o `cityVillage` para centro poblado). La tarjeta se oculta fuera de ese contexto o después
del vencimiento, y la ruta directa falla cerrada.

El alcance clínico es exclusivamente pacientes adultos con DNI de ocho dígitos. Menores, personas ya existentes por
DNI, duplicados de DNI o de nombre/fecha/sexo dentro del Excel, metadata de identificadores incompleta y cualquier
resultado ambiguo se bloquean para registro o reconciliación manual. El tipo DNI debe ser `UNIQUE`; todos los identificadores
obligatorios/primarios deben tener una fuente automática válida, y todas las políticas de ubicación se validan antes
de consumir un valor IdGen.

El importador calcula el hash de los bytes exactos y deriva un UUID v5 estable por hash/fila/DNI. Antes de cualquier
escritura ejecuta un preflight completo con lecturas frescas, y lo repite dentro de un Web Lock exclusivo. Usuario,
ubicación, build y archivo se vuelven a comprobar antes de cada paciente. Cada alta se reconcilia con una lectura
fresca antes de avanzar; el primer fallo o resultado incierto detiene el lote y marca las filas restantes como no
intentadas. No existe rollback automático del lote ni una degradación sin Web Locks.

El reporte omite nombres, DNI, fecha de nacimiento y domicilio del Excel; conserva fila, estado y UUID para
reconciliación. Aun así contiene identificadores clínicos y debe mantenerse en el almacenamiento cifrado aprobado,
nunca en tickets/PR públicos. La plantilla usa solo un ejemplo inequívocamente sintético y su DNI reservado no es
importable.

La preparación, ejecución sintética, reconciliación, cierre y desactivación se describen en
[el runbook de carga masiva](../../../docs/runbooks/bulk-patient-import.md). Ninguna validación local sustituye el smoke
coordinado en DEV/QLTY; nunca ejecutar este flujo contra PROD ni con datos reales durante pruebas.

## Configuring the Registration App to collect custom observations

[PR-221](https://github.com/openmrs/openmrs-esm-patient-management/pull/221) made it possible to configure the registration app to include obs, as demoed in the gif video below, using fieldDefinitions:

![Peek 2022-07-13 15-14](https://user-images.githubusercontent.com/1031876/178846444-ac4da88a-073f-4ed2-bf00-a07cf3ab6d2f.gif)

## Resource loading behavior

Patient registration depends on metadata loaded at runtime: address template, relationship types, and patient identifier types.

Queued registration writes share the queue synchronization abort signal, including the patient-photo attachment fallback.
An interrupted upload must remain associated with the original queue owner and must not start under a later session.
At synchronization time, registration requires a loaded, authenticated session for the queue owner and passes that
session's current user and privileges to the save handler. The queued provider and registration context are preserved;
the queued session snapshot is not mutated. Loading, expired, missing-user, or different-user sessions fail before the
save handler runs and leave the item available for a later authenticated retry through the shared queue.
Validate this contract with `yarn workspace @sihsalus/esm-patient-registration-app test src/offline.test.ts` and the
shared offline queue tests. Before merging, also verify reconnection, session expiry, and changed permissions using
synthetic registrations in coordinated DEV/QLTY; unit tests do not replace that smoke test.

Queued registrations require the queue's item-scoped `updateContent` capability before writing. The existing transaction
state is persisted before each attempted write and after each confirmed result, including identifiers, demographics,
responsible people, relationships, observations and photos. Identifier writes run sequentially so a failed step cannot
leave unobserved writes running behind it. Retrying after a definitive HTTP rejection resumes from confirmed progress.
Transport errors, server errors, cancellation or a failed completion checkpoint leave an attempted-write marker and
block automatic replay until the backend result is reconciled. Once offline synchronization has started, reopening the
ordinary online form cannot resume the transaction without the queue's persistence capability, even when earlier writes
are confirmed. A queued photo failure retains the registration for recovery instead of discarding the captured photo.

Offline replacement is atomic and rejects once the stored registration has progress, preventing an edit from resetting
confirmed or ambiguous writes. No database migration is required; the checkpoint data is additive and contains no
callbacks. Existing in-memory online transactions retain their retry behavior. Pending registrations previously attempted
by an older client may lack this journal and require operational reconciliation; upgrading does not prove that those
older writes never committed. Close older tabs before rollout or rollback and preserve the managed browser profile.
The local integration test uses the real form manager, queue and IndexedDB cloning with synthetic resource adapters.

Existing-patient offline refreshes require confirmed fresh network responses. A stale cached success cannot complete the
refresh, and each stable cache entry is replaced only after its corresponding network response succeeds.

- New registrations must wait for patient identifier types before submission, because the form cannot safely create the required identifiers without that metadata.
- Editing an existing patient may continue when identifier types are temporarily unavailable, as long as the form already has existing identifiers. The existing identifiers remain visible, but adding or changing identifier types is disabled until the metadata loads.
- Relationship controls are shown only after relationship types are available. If they cannot be loaded, the section shows an error state instead of an endless skeleton so the rest of the edit flow can still be used.
- Removing or replacing a persisted relationship requires the OpenMRS `Delete Relationships` privilege. Online submission checks it before writing identifiers or demographics, so an unauthorized relationship delete cannot leave a partially updated patient.
- An expected relationship permission denial is shown as a warning with guidance to ask an authorized user; it still blocks the save. Retry checks use the person UUID already resolved by the transaction when the form row has an empty UUID, while changes to that person still require a fresh permission check.
- Address quick search is rendered only after the address template is available. This prevents a search-only address section where the user can find an address but cannot see or edit the address fields.

Offline download presence is checked through `areOfflineResourcesCached`, which rejects unowned or historical
responses. [Shared ownership and cleanup rules](../../libs/esm-offline/README.md#download-ownership-and-verified-cleanup)
apply to worker/consumer rollout and rollback.
