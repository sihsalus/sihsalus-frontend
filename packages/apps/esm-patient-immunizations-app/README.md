# esm-patient-immunizations-app

Microfrontend consolidado de vacunacion para SIHSALUS.

Este modulo vive en `packages/apps/esm-patient-immunizations-app`, se publica como `@sihsalus/esm-patient-immunizations-app` y reemplaza al upstream `esm-patient-immunizations-app` con adaptaciones para el esquema MINSA.

Base tecnica:

- upstream OpenMRS `openmrs-esm-patient-chart` `v12.1.0`
- ajustes funcionales locales preservados del fork de inmunizaciones
- configuracion de secuencias y etiquetas adaptadas a vacunacion MINSA

Estado de alineamiento:

- La base de comparación upstream es `v12.1.0`.
- La referencia actual es NTS N.° 246-MINSA/DGIESP-2026, aprobada por RM 561-2026-MINSA.
- Los UUID de productos de las secuencias reutilizan el export OCL de inmunizaciones `2026-06-30`. Las edades de las pautas infantiles verificadas se evalúan en meses calendario; no se interpreta 60 días como dos meses. Los números históricos de dosis y refuerzos no se convierten.
- La entrada de hexavalente depende del agotamiento de pentavalente/IPV en los niveles nacional, regional y local; el primer refuerzo DPT se sustituye en 2027. Se conserva la pauta anterior mientras el programa determine la transición. Hexavalente y meningococo requieren curación y publicación canónica OCL; no se generan UUID operativos alternativos en frontend.
- La segunda dosis de varicela y Nirsevimab figuran en el calendario con su condición (`condition`) y nunca como pendientes. La vacuna materna contra VRS y meningococo dependen de población o evaluación específica y conservan su registro manual.
- La influenza se registra como "Dosis anual": `yearlyUntilMonths` crea una fila por año de edad y el aviso de duplicado solo compara el mismo año calendario. Desde los 3 años se usa la presentación de adulto (§6.1.1.20).
- `catchUpEndsAtMonths`/`catchUpEndsAtDays` guardan el límite de rescate del anexo 2, `minIntervalInDays` el intervalo mínimo entre dosis e `isLiveParenteral` la separación de un mes entre vacunas vivas inyectables (anexo 1). Todos son avisos; ninguno bloquea el guardado.
- "Otra dosis" permite registrar un número fuera de la pauta regular, como las tres dosis de VPH en personas con VIH.
- `equivalentVaccineUuids` hace que otro producto cuente para la misma dosis. Se usa para VPH bivalente y queda listo para hexavalente, neumococo 20-valente y VPH nonavalente cuando tengan concepto canónico.
- Los valores predeterminados describen la pauta infantil regular revisada; no son un calendario completo por curso de vida. El calendario publicado en `vaccinationschedule.schedule.PE` conserva su mecanismo existente y debe revisarse por el programa para el establecimiento; solo cuentan las entradas con el UUID de una vacuna.
- En menores de 12 años, el detalle de vacunación muestra el "Calendario por edad": qué dosis constan, cuáles no tienen registro, cuáles vienen y cuáles pasaron su límite. Agrupa las dosis por edad; "Por registrar" deja las que pueden registrarse hoy y las de la siguiente edad, y "Todas" muestra el calendario completo. "Sin registro" no significa que la dosis no se haya aplicado. Desde ahí se abre el formulario con la vacuna y la dosis elegidas.
- La página "Calendario de vacunación" muestra el calendario vigente, el mismo que usa la hoja del paciente, y no lo edita. La cuadrícula anterior guardaba nombres como `hvb` en lugar de conceptos, de modo que publicar una versión dejaba la hoja sin las dosis de la norma, y su formato no guarda límites de edad ni la numeración de los refuerzos.
- El formulario muestra advertencias cuando una dosis configurada se registra fuera de la ventana de edad MINSA. No bloquea el guardado porque pueden existir rescates, campañas o indicaciones especiales.

### Límite verificado del backend FHIR2 (21 de octubre de 2026)

Este cambio protege el payload saliente; no demuestra preservación del encuentro REST original en el servidor. En FHIR2 4.3.0, `Encounter/<visitUuid>` referencia la visita: el traductor selecciona su última atención de inmunización y asigna ese encuentro al grupo y sus observaciones. El ensayo sintético DEV/QLTY con una atención posterior devolvió HTTP 500 al intentar cambiar un campo inmutable de `Obs`. No se verificó una reasignación persistida ni una edición exitosa. La limpieza de los recursos sintéticos pasó en ambos entornos.

Además, una creación FHIR con `status=not-done` volvió como `completed` en ambos entornos, consistente con el estado fijo del [traductor 4.3.0](https://github.com/openmrs/openmrs-module-fhir2/blob/4.3.0/api/src/main/java/org/openmrs/module/fhir2/api/translators/impl/ImmunizationTranslatorImpl.java#L457). El código tampoco ofrece un roundtrip de `recorded`. Son bloqueos de backend: no se corrigen agregando propiedades al payload ni habilitando una segunda escritura después de un fallo. Se requiere corrección backend y aceptación clínica antes de considerar resuelto el flujo FHIR.

Las pruebas remotas identificaron el frontend `bc72757d708ad2a404bfe97e25649f8e53c74f0b`, FHIR2 4.3.0 y REST 3.5.1-sihsalus.1. Son evidencia de contratos API con pacientes sintéticos y operador autorizado, no aceptación del navegador del PR ni validación de un rol clínico. Este PR permanece en borrador, sin merge ni despliegue.

Configuracion de conceptos:

- `immunizationConceptSet`: default `CIEL:984`. Debe resolver a un set/concepto con las vacunas seleccionables como respuestas.
- `fhirConceptMappings.immunizationResourceConcept`: default `CIEL:1421`. Debe existir como mapping unico en el content package para que el recurso FHIR2 `Immunization` pueda leer y guardar.

Contratos de frontend:

- Los conceptos y mappings de vacunacion deben venir de `config-schema`; no agregar UUIDs clinicos hardcodeados.
- La persistencia alternativa sólo se habilita ante un error HTTP 501 clasificado `fhir-setup`, con `ampathFormPersistence.enabled=true`. Errores de mappings, validación, permisos o mensajes que sólo contienen «501» no habilitan otra escritura.
- Para una captura nueva, el resolver compartido verifica un único Form REST publicado y activo de nombre `INMU-001-REGISTRO DE VACUNACIÓN`, versión `1.1.0`. Un UUID configurado también debe coincidir con ese contrato. El UUID superior del JSON AMPATH no identifica el Form persistido.
- Estado, motivo y contexto reutilizan `sihsalus:4460–4462` del contenido. Los UUID de apetito, sed y sueño no se reinterpretan ni se usan como alternativa histórica.
- Un estado canónico ausente o desconocido se muestra como «Estado no verificado». El registro permanece en la historia, sin contar como aplicación, última vacunación o dosis duplicada. Su edición exige seleccionar explícitamente `completed` o `not-done`; el estado de lectura `unverified` nunca se persiste ni convierte observaciones históricas automáticamente.
- La captura nueva exige el profesional vinculado a la sesión. El encuentro REST incluye proveedor y rol funcional configurable `Responsable del registro de inmunización` (`738ba7c1-354f-47f8-b6d4-9d705ce05731`), cuya provisión requiere el content coordinado. Ese rol no atribuye una profesión ni otorga permisos.
- Antes de editar una vacuna FHIR, se relee el recurso sin caché y se verifican su tipo, identificador y paciente contra la edición. Un fallo de lectura o una identidad no verificable bloquea el PUT. El payload conserva paciente, referencia de encuentro, ubicación, profesional y fecha de registro (`recorded`) originales; los datos históricos ausentes no se rellenan con la sesión actual. Los campos clínicos opcionales que el editor quite siguen enviándose vacíos u omitidos, según su mapper. Esta lectura no introduce control de concurrencia entre GET y PUT. La creación mantiene su POST y contexto explícito.
- Las lecturas REST recorren el tipo de encuentro y la observación canónica de producto, incluyendo versiones anteriores del Form. Al editar un encuentro REST se conservan Form, proveedor, fecha/hora, visita y ubicación originales. La fecha de administración completada se conserva en su observación propia; una no aplicación no genera fecha de administración. La nueva versión `1.1.0` distingue fecha del registro y fecha de administración; el timestamp completo del registro debe estar dentro de la visita, sin sustituirlo por la medianoche del día elegido.
- La fecha del encuentro solo se interpreta como administración para el nombre de Form configurado y las versiones verificadas de `encounterDateAdministrationFormVersions` (predeterminado: `1.0.0`). La lectura solicita nombre/versión. En `1.1.0`, formularios desconocidos y metadatos ausentes, una fecha de administración no informada permanece vacía; no se sustituye por registro ni por hoy al editar. Un evento aplicado sin fecha sigue accesible en la historia, pero no acredita «última vacunación». Confirmar una aplicación al editar exige su fecha; una no aplicación no la requiere.
- Al seleccionar una vacuna, se limpia una dosis heredada que no pertenece a sus opciones. La dosis sigue siendo opcional: dejarla vacía no envía un número; elegir bOPV «2do Refuerzo» envía `12`. Los ordinales históricos fuera de la pauta conservan una etiqueta explícita y su valor original.
- Las dosis ya registradas producen una advertencia y no excluyen opciones: el profesional puede registrar aplicaciones anuales o corregir datos. Un registro `not-done` no equivale a una dosis administrada.
- Las pautas predeterminadas no calculan la próxima fecha con intervalos aproximados; el profesional la confirma. Los calendarios institucionales publicados conservan su configuración existente de intervalos.
- Si `ampathFormPersistence.enabled=false`, el modulo depende directamente de FHIR2 `Immunization`; un `501` debe mostrarse como error operativo claro para QA/backend.
- El mapper de alta REST rechaza un contexto con paciente, tipo de encuentro, formulario, visita, ubicación, profesional, fecha/hora de registro o rol funcional ausentes, vacíos o compuestos solo por espacios; la fecha/hora debe poder interpretarse como fecha. El rechazo ocurre antes de construir el payload. La edición de observaciones sigue omitiendo el contexto de alta y conserva el encuentro original. Se mantienen ambos roles de proveedor requeridos por el contrato FHIR2 y su deduplicación; este control no verifica existencia de metadatos, permisos ni pertenencia de la visita en el servidor.
- Las observaciones REST de administración, vencimiento y próxima dosis se serializan con el timestamp completo y desplazamiento horario de `toOmrsIsoString`, conservando el día calendario. DEV y QLTY rechazan `YYYY-MM-DD` con HTTP 400; las regresiones cubren UTC y Lima. Esto no modifica la fecha/hora del registro.
- El usuario final no debe ver detalles tecnicos del endpoint, salvo que sea una pantalla de diagnostico.
- Las advertencias MINSA por edad/dosis no deben bloquear guardado sin una regla clinica explicita.
- Si una vacuna de la NTS no existe en content/backend, debe estar deshabilitada o documentada como pendiente, no simulada silenciosamente.
- En «Vacunación reciente», la fecha/hora de aplicación determina el registro
  mostrado. Si varios registros de una vacuna tienen exactamente la misma
  fecha/hora, se muestra el mayor número de dosis entero positivo registrado,
  conservando la etiqueta de secuencia configurada cuando exista. El número procede de FHIR
  `protocolApplied.doseNumberPositiveInt` o de la observación configurada de
  Ampath; nunca se calcula contando registros. Este desempate no determina la
  hora real de aplicación ni valida la pertinencia clínica de las dosis.

TODO content/backend:

- QLTY 2026-07-04: `GET /openmrs/ws/fhir2/R4/Immunization?patient=<synthetic-empty-uuid>` responde `200` con Bundle vacio. Mantener el fallback Ampath/REST, pero ya no tratar el `501` como bloqueo activo para esa consulta.
- Validar en el content reference application que `CIEL:1421` exista como mapping unico para FHIR2 `Immunization`.
- Validar que `CIEL:984` resuelva al set local correcto de vacunas, o sobreescribir `immunizationConceptSet` en config con el mapping/UUID local.
- Confirmar que las vacunas configuradas como respuestas del set local existan como conceptos activos y con mappings estables.
- Verificar en el entorno la lectura y escritura de VRS/Nirsevimab, incluyendo su clasificación y las reglas aplicables del programa; disponer de la opción no acredita ese ensayo.

TODO QA/QLTY:

- Probar formulario por formulario en QLTY: abrir, completar campos obligatorios, guardar, recargar, editar si aplica y confirmar que FHIR2/widgets leen los datos persistidos.
- Para el alta REST, verificar con una visita y profesional sintéticos que el contexto completo se conserva tras guardar y recargar; una configuración sin rol funcional debe bloquear el payload. Confirmar también que editar observaciones conserva el contexto anterior. El ensayo API sintético del 21 de octubre de 2026 pasó en DEV y QLTY con fechas REST completas: contexto conservado y revisión nativa de la nota verificada. No acredita el formulario del PR desplegado ni el rol clínico; esa aceptación sigue pendiente.
- Mantener healthcheck de FHIR2 `Immunization` en QLTY; debe responder bundle vacio o con recursos, no `501`, antes y despues de los cambios de content.
- Probar el flujo end-to-end de vacunación: abrir formulario, registrar vacuna, guardar, recargar y confirmar lectura por FHIR2.
- Probar un paciente sin inmunizaciones, un paciente con esquema parcial y un paciente con dosis fuera de ventana de edad para validar advertencias MINSA.
- Confirmar permisos de usuario para crear y editar inmunizaciones en QLTY.
- Para la edición FHIR, corregir una vacuna sintética desde otra consulta y ubicación y verificar tras recargar que profesional, encuentro, ubicación y `recorded` originales se conservan. Verificar también la retirada de lote/dosis opcionales y el rechazo sin escritura cuando falle la lectura o no coincida el paciente. Las regresiones locales usan mocks. El ensayo API del 21 de octubre de 2026 falló en DEV y QLTY: con una atención posterior en la misma visita, FHIR2 4.3.0 intenta reasignar el encuentro de la observación y OpenMRS devuelve HTTP 500. La persistencia del contexto y la retirada de campos opcionales siguen bloqueadas; el PR no está desplegado.
- Para el reporte #393, verificar con datos sintéticos el resumen de dosis 1, 2
  y 3 con una misma fecha, tanto antes como después de recargar; debe mostrar 3
  y conservar los tres registros al expandir la fila. Una dosis 1 de fecha
  posterior debe seguir siendo la más reciente. Comparar con la respuesta
  persistida: si todos los registros contienen dosis 1, el frontend debe seguir
  mostrando 1, y corresponde investigar el registro sin inventar una secuencia.
- Volver a incluir la pantalla de vacunación infantil en los GIFs CRED cuando el save/read real este validado en QLTY.

TODO i18n/UI:

- Agregar smoke tests que detecten claves crudas visibles en vacunación y CRED infantil.
- Verificar el estado vacío ante un `501` confirmado con alternativa REST disponible; un fallo de ambas lecturas debe conservarse como error y bloquear el guardado.
- Revisar labels de dosis, advertencias y acciones en español para que no mezclen terminología clínica con claves técnicas.

### Reportes de inmunización #376–378

El formulario indica sus campos requeridos con asterisco: fecha, vacuna, estado
y contexto. El motivo es obligatorio cuando la vacuna no se aplicó. Dosis, lote,
fabricante y demás campos opcionales conservan su validación. Un fallo al leer
el historial bloquea el guardado; no equivale a un historial vacío. Los errores
de guardado conservan el formulario y muestran mensajes traducidos sin respuestas
técnicas ni identificadores del servidor. No se agrega un fallback de escritura
ante un error de validación FHIR.

Los reportes [#376](https://github.com/sihsalus/sihsalus/issues/376) y
[#377](https://github.com/sihsalus/sihsalus/issues/377) siguen bloqueados para su
resolución completa: FHIR2 exige un proveedor con el rol configurado para la
atención de inmunización. El código fijado por la distribución en
`069deb714818428540719182472ea13711628526` reutiliza la última atención de
inmunización de la consulta y rechaza su lectura si falta ese proveedor/rol; ver
[ImmunizationTranslatorImpl](https://github.com/openmrs/openmrs-module-fhir2/blob/069deb714818428540719182472ea13711628526/api/src/main/java/org/openmrs/module/fhir2/api/translators/impl/ImmunizationTranslatorImpl.java)
y [ImmunizationObsGroupHelper](https://github.com/openmrs/openmrs-module-fhir2/blob/069deb714818428540719182472ea13711628526/api/src/main/java/org/openmrs/module/fhir2/api/util/ImmunizationObsGroupHelper.java).
La referencia FHIR `Encounter/<visitUuid>` es parte de ese contrato; no debe
sustituirse por un UUID de atención REST.

Mitigación frontend (sin cambios de backend/content):

- Antes de crear una vacuna por FHIR, el formulario consulta por REST
  (`GET /encounter?patient=...&visit=...&encounterType=...`) la última atención
  del tipo `ampathFormPersistence.encounterTypeUuid` de la consulta y, si no
  tiene un proveedor con el rol `unknownEncounterRoleUuid` (default
  `a0b03050-c99b-11e0-9572-0800200c9a66`, "Unknown"), lo agrega con el
  profesional de la sesión (`POST /encounter/<uuid>/encounterprovider`).
  `unknownEncounterRoleUuid` debe coincidir con la propiedad global de FHIR2
  `fhir2.administeringEncounterRoleUuid`, que selecciona el rol de atención
  administrador y por defecto es el rol "Unknown". Si la
  sesión no tiene profesional asociado, no guarda y muestra un error; si esa
  consulta previa falla, tampoco guarda y lo indica. Esa consulta REST solo ve
  atenciones no anuladas, mientras que FHIR2 considera todas las de la
  consulta, por lo que una última atención de vacunación anulada no se repara.
- El fallback AMPATH crea la atención con el rol funcional de registro y el rol requerido por FHIR2, sin duplicarlos cuando coinciden.
- Si la lectura FHIR falla con el diagnóstico de FHIR2 sobre el rol de atención
  faltante (cualquiera sea el nombre del rol), el resumen y la vista detallada
  muestran un estado de error específico con el botón
  "Reparar" (solo con profesional en sesión), que agrega el rol a la atención
  indicada y recarga el historial.
- En el resumen, las dosis con la misma fecha se ordenan por número de dosis
  descendente, de modo que "Vacunación reciente" muestra la última dosis (#393).

Queda pendiente aceptación en QLTY con paciente sintético y rol CRED.

### Fuentes y aceptación pendiente de la revisión del 19 de octubre de 2026

[NTS 246, parte 1](https://cdn.www.gob.pe/uploads/document/file/10154198/8265031-nts-n-246-minsa-digiesp-2026-parte-1.pdf): §6.2.2 y notas, páginas 45–47; anexos 1–2, páginas 79–80. Los valores predeterminados separan IPV de bOPV, usan la tercera dosis de neumococo a doce meses y SPR a doce/dieciocho meses. No crean reglas universales para las condiciones especiales del §6.3.

El cambio conserva los mecanismos nativos de Form/encuentro y el calendario existente. Requiere revisión del programa de inmunizaciones, content con el rol coordinado y un ensayo sintético de alta, reapertura y edición tanto FHIR como REST. Las regresiones locales no acreditan una integración clínica desplegada. Los registros históricos bajo conceptos incorrectos requieren revisión clínica separada; no se migran automáticamente.

La edición REST relee el encuentro, verifica el mismo paciente y envía los UUID existentes para identificar las observaciones. Una corrección puede generar un UUID nuevo mediante la revisión nativa, enlazado por `previousVersions`; no se exige que la versión activa conserve el UUID anterior. La actualización envía únicamente observaciones; no reasigna paciente, tipo, formulario ni otro contexto del encuentro. Los campos retirados se anulan explícitamente; las observaciones ajenas se conservan y una duplicación activa de una pregunta canónica bloquea la edición. El setter de REST no sustituye por concepto ni anula las observaciones omitidas. Se reutiliza la revisión/anulación nativa, conforme a [EncounterResource1_8](https://github.com/sihsalus/openmrs-module-webservices.rest/blob/9dcfc9f6efd0d296ae1973696324f227b0bcb658/omod/src/main/java/org/openmrs/module/webservices/rest/web/v1_0/resource/openmrs1_8/EncounterResource1_8.java#L262). Este cambio necesita ensayo integrado de actualización y anulación, además de las regresiones del payload.

### Verificación normativa y de persistencia del 21 de octubre de 2026

La [matriz NTS 246](../../../docs/clinical/immunizations-nts246-verification.md) separa requisitos, evidencia y pendientes. No se acredita cumplimiento integral: DEV y QLTY conservan la no aplicación por REST, pero FHIR2 4.3.0 la devuelve como `completed`. La edición FHIR con una atención posterior en la misma visita devuelve HTTP 500 por intentar cambiar el encuentro de una observación. Un GET/PUT de contexto protegido en frontend no corrige ese contrato del backend. No se amplía el fallback de escritura; deben corregirse y revalidarse backend/content antes de aceptación clínica.
