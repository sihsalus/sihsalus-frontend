# esm-patient-chart

This microfrontend provides the underlying framework on top of which all the individual widgets are run. It sets up the layout of the patient chart and handles routing between the chart summary and widget dashboards. It also sets up core extensions, the workspace, the side and nav menus, visits functionality as well as offline mode.

## Rol dentro de SIH Salus

`esm-patient-chart-app` es una zona critica. Es el contenedor de historia clinica del paciente y coordina:

- banner del paciente;
- left sidebar del chart;
- right sidebar y acciones contextuales;
- visit/consulta activa;
- workspaces de registro clinico;
- extension slots de otros microfrontends;
- widgets de resumen, resultados, ordenes, FUA, notas, listas, condiciones y datos clinicos.

Un cambio pequeno aqui puede romper multiples apps porque muchas extensiones dependen del mismo layout y del mismo contexto de paciente/visita.

## Contratos funcionales

### Búsqueda clínica en el chart

La primera iteración prepara una búsqueda de solo lectura en los dashboards
del chart, desactivada por defecto mediante `clinicalSearchEnabled` hasta que
cubra todos los datos clínicos visibles. El proveedor inicial busca por nombre,
tipo, estado y fecha de inicio en el historial completo de problemas y
antecedentes del paciente, mediante `usePatientConditions`. Este recurso recorre
las páginas REST, valida la identidad del paciente y reutiliza la caché del
módulo de condiciones; el chart no mantiene una segunda implementación de
paginación. La consulta empieza cuando el usuario escribe y no se persiste ni
se registra en logs. El componente se oculta sin el permiso
`app:hoja.clinica.condiciones` o si el paciente cargado no coincide con la ruta.
Cada coincidencia abre `/chart/Antecedentes` y enfoca la fila del registro
correspondiente. La selección contiene solo el UUID del registro y el del
paciente, vive en memoria durante la navegación y no añade la consulta a la URL.
Si el registro desaparece antes de abrirlo, la tabla informa que ya no está
disponible.
Una lectura fallida muestra un error sin exponer datos técnicos y nunca se
presenta como una búsqueda sin resultados. La búsqueda tolera tildes y palabras
en distinto orden. Aún no incluye visitas, órdenes, medicamentos ni resultados;
la cobertura futura requiere contratos de lectura y permisos verificados para
cada fuente. No habilitar el flag en un ambiente compartido antes de completar
esa cobertura y la validación clínica con datos sintéticos en DEV/QLTY. La
[matriz de cobertura](../../../docs/clinical/chart-search-coverage.md) define
los proveedores y criterios pendientes.

- No registrar datos clinicos si no existe una visita/consulta activa, salvo flujo explicitamente documentado.
- No cambiar nombres de workspaces, modales o extension slots sin actualizar consumidores.
- No esconder errores de registro: si un workspace o modal no existe, el mensaje debe indicar el nombre faltante y la accion esperada.
- No reemplazar componentes estructurales por `div` salvo que se documente el motivo y se valide el layout.
- El banner del paciente debe ser estable: `Mostrar mas` no debe ocultar el resumen ni romper el layout.
- El left sidebar debe mostrar labels traducidos; keys como `caseMonitoringEncounters` son defectos.
- El right sidebar debe conservar acciones criticas: ordenes, FUA, notas de visita, formularios y listas de pacientes.

En escritorio, el contenedor compartido de workspaces participa en la grilla del
shell y reserva el ancho de la barra de acciones y del workspace abierto. El
banner y el contenido central deben terminar antes de esa columna. Los grupos
configurados como overlay conservan la superposición explícita y en tablet la
barra conserva su posición inferior. La regresión visual se comprueba con
`node --test --test-name-pattern="workspace rail" packages/tooling/scripts/styles.browser.spec.js`.

### Apertura de historias recientes

El chart añade `isPatientChart: true` únicamente al estado de su `patient-header-slot`, después de cargar
un paciente FHIR cuyo ID coincide con el UUID de la ruta. Esta señal permite que Patient Search registre
la apertura en el historial de la sesión sin confundirla con un formulario de citas u otro consumidor del
mismo slot. Los demás slots conservan su contexto sin esa marca. Los formularios contextuales no deben
emitirla; no concede permisos ni sustituye las barreras de sesión, paciente y acceso del tracker.

### Orden del menú de historia clínica

El orden SIH Salus se mantiene en un solo lugar:
[`config/frontend.json`](../../../config/frontend.json), dentro de
`@sihsalus/esm-patient-chart-app.extensionSlots.patient-chart-dashboard-slot.order`.
Usa IDs de extensiones y el mecanismo nativo de OpenMRS; no depende del idioma
ni del orden de carga de los microfrontends. Los números `order` de cada
`routes.json` quedan como respaldo para instalaciones sin esta configuración.

| Bloque de orden            | Accesos, en secuencia                                                                          |
| -------------------------- | ---------------------------------------------------------------------------------------------- |
| Atención y agenda          | Resumen, Signos vitales y biometría, Consulta externa, Citas, Consultas                        |
| Contexto clínico           | Alergias, Antecedentes (condiciones e historia social), Ficha familiar                         |
| Tratamiento y estudios     | Medicamentos, Órdenes, Resultados, Imágenes, Procedimientos, Adjuntos                          |
| Prevención y continuidad   | Vacunación, Tamizajes, Programas, Seguimiento de casos, Pérdida de seguimiento, Interconsultas |
| Atención especializada     | CRED, Gestantes, Odontología, Psicología, Terapia física                                       |
| Administración y operación | Facturación, Acciones sin conexión                                                             |

Estos bloques describen la secuencia; no añaden carpetas ni ocultan opciones.
Citas queda junto a la atención actual y el historial de consultas, no al final
de especialidades. CRED y Gestantes ofrecen cada uno un acceso principal con
pestañas internas. La configuración retira sus enlaces de grupo anteriores;
las rutas históricas y los marcadores invisibles que las registran se conservan.

Antecedentes reúne condiciones e historia social en un solo enlace visible. Las
extensiones históricas conservan sus rutas y permisos: el enlace de historia social
solo se muestra si el de condiciones no está asignado, por ejemplo para un perfil
que solo tiene lectura social. Ambos conservan sus posiciones contiguas en la
configuración canónica; no se añade un segundo ordenador de navegación.

El orden no concede privilegios, no habilita módulos opcionales ni modifica
visibilidad online/offline. Los elementos sin permiso o no instalados se omiten
sin alterar el orden relativo de los demás. Extensiones nuevas no listadas se
conservan después de las configuradas con el orden de respaldo de OpenMRS;
al agregar un acceso visible al producto, ubícalo explícitamente en esta lista.
Un override del implementador puede reemplazar `order` y seguir usando `remove`
sin que el chart vuelva a insertar elementos retirados.

El contenedor de dashboards no añade un título exterior sobre las tarjetas.
Cada sección conserva sus encabezados internos; los títulos de los metadatos
siguen disponibles para los enlaces del menú.

En móvil, cada extensión queda limitada al ancho de su dashboard, incluso
cuando contiene una tabla ancha. Las columnas permanecen accesibles mediante
el desplazamiento horizontal del contenedor de la tabla; no ensanchan el chart
ni se ocultan. La regresión compila los estilos reales y verifica el contenedor
del chart, la extensión y el desplazamiento de la tabla a 1280, 768, 420 y 320 px:
`node --test --test-name-pattern="chart dashboards" packages/tooling/scripts/styles.browser.spec.js`.

La regresión `esm-extensions/src/patient-chart-navigation.test.ts` contrasta la
lista con todos los manifests y prueba el motor real de asignación, permisos,
modo offline, extensiones opcionales y overrides. Antes de integrar un cambio
de menú, ejecutar también `yarn test:tooling`: su control sin caché detecta IDs
duplicados, desconocidos o nuevos accesos sin posición incluso cuando el CI
incremental solo selecciona la app que los registra. Los inputs de caché de
tests incluyen la configuración y todos los manifests de rutas.

Validar también en DEV/QLTY el rol clínico y uno restringido, español e
inglés, navegación con teclado, menú de escritorio/tablet y conservación del
paciente al abrir Citas y volver al Resumen. Las pruebas locales no sustituyen
ese smoke autenticado ni requieren crear citas para comprobar el orden.

### Lecturas clínicas al iniciar una consulta

El formulario consulta las inscripciones del paciente solo cuando está activa
la opción `showRecommendedVisitTypeTab` y la sesión tiene `Get Patient Programs`.
En los demás casos mantiene el tipo indicado por la cita o el selector habitual.

El componente compartido `usePatientPhoto` de la versión local de
`@openmrs/esm-styleguide` requiere `Get Observations` para leer la foto actual
y las imágenes antiguas. Sin ese permiso, la cabecera usa el avatar habitual.
Probar la llegada con Admisión y comprobar que las sesiones clínicas con
permiso conservan la foto y el filtro de adjuntos.

### Fecha y hora de la consulta

El diálogo de inicio admite `newVisitOnly` para continuar una atención cuya
consulta anterior terminó. En ese modo explica que se creará otra consulta,
oculta la edición de visitas pasadas y exige conexión, sesión autenticada y
capacidad de inicio clínico. `dashboardName` permite volver al panel clínico
autorizado al abrir el formulario existente. No se proporciona `visitToEdit`
ni se copian datos de la consulta cerrada. Los consumidores habituales del
diálogo conservan su comportamiento.

Fecha y Hora se presentan como campos separados: se alinean cuando el panel
ofrece espacio y se apilan en paneles estrechos, independientemente del ancho
de la pantalla. AM/PM permanece junto a la hora y los errores quedan visibles.

Con conexión, la preselección y el límite de fecha/hora futura usan `Date` de
una respuesta fresca de `GET /ws/rest/v1/session`, sin caché. La referencia
avanza con `performance.now()` para que cambios del reloj del equipo no alteren
la validación. Se mantiene la visualización en la zona horaria del navegador y
el payload conserva el instante con zona mediante el serializador existente.
Los despliegues deben conservar ese header HTTP y sincronizar los relojes del
servidor y proxy; no es una garantía frente a un reloj del servidor incorrecto.

Antes de guardar se vuelve a verificar la hora. Una respuesta fallida o un header
ausente/inválido impide iniciar o actualizar una consulta; no se inventa una
hora ni una tolerancia. La admisión de cola, que oculta estos campos, toma esa
misma referencia fresca. El reintento de acciones de una consulta ya persistida
conserva su identidad y no vuelve a crearla por un fallo del reloj.

Al editar, se conservan las fechas persistidas. Una actualización de la referencia
no reemplaza campos modificados manualmente. La hora sigue teniendo precisión de
minutos en el formulario; no se arrastran segundos ocultos. Sin conexión se conserva
la preselección con el reloj local y el comportamiento offline existente, sin
atribuirle sincronización con el servidor.

Regresiones: `visit-form.test.tsx` y `visit-form.resource.test.ts` cubren reloj del
cliente adelantado/atrasado, medianoche/mediodía, errores de lectura, límite futuro,
edición manual y modo offline. La regresión de estilos usa Carbon real en Chromium.
La aceptación contra el backend de DEV/QLTY y la sincronización offline requieren
su smoke coordinado con pacientes sintéticos antes de promover este comportamiento.

### Acompañante por consulta

El acompañante seleccionado al iniciar una consulta pertenece únicamente a esa visita. No debe crearse una relación
permanente entre la persona y el paciente ni reutilizarse automáticamente en atenciones posteriores.

- Configuración frontend: `companionVisitAttributeTypeUuid`.
- Tipo de atributo de visita SIH SALUS: `710da0b9-e15f-47f0-827a-e97f1937c81d`.
- Valor almacenado: UUID de la `Person` seleccionada como acompañante.
- Cardinalidad backend: `0..1` por visita, usando `FreeTextDatatype`.
- En menores de edad la selección de una persona adulta es obligatoria; en adultos es opcional.

### Cobertura de la consulta

El formulario de inicio/edición aplica el financiador efectivo de la visita, que puede corregir la
afiliación administrativa de la persona para esa atención:

- SIS muestra número, estado y fecha/hora de acreditación mediante los cuatro atributos canónicos que el
  formulario reinyecta siempre. Al editar, la fecha persistida vuelve a mostrarse; borrarla conserva un valor
  vacío y nunca lo sustituye silenciosamente por la fecha actual.
- Otra IAFAS muestra el número de póliza y oculta los campos SIS.
- Autofinanciamiento muestra solo el financiador.
- Cambiar de financiador limpia los complementos del anterior y el payload vuelve a sanearlos antes de
  persistir.
- DNI, CE, pasaporte, HCE y los identificadores sin tipo nunca se copian como número de seguro. La única
  excepción es `E-########` del tipo configurado en `sisTemporaryAffiliationPatientIdentifierTypeUuid`, y
  solo cuando una lectura REST fresca confirma el identificador canónico vigente, el financiador es SIS y la
  persona conserva acreditación Vigente con fecha/hora ISO completa y método `manual-web`, `setisis` o
  `siasis-adt`; FHIR vacío/obsoleto, un E con separador o longitud inválidos, otro tipo, evidencia ausente o modo
  offline falla cerrado.
  El mismo snapshot fresco se reutiliza en la copia posterior para no abrir una segunda carrera de lectura.

El método de verificación aún no forma parte de los atributos de visita: se valida desde persona antes de crear
el snapshot, pero esa procedencia no queda disponible en la visita histórica ni en FUA. Añadir método/usuario al
snapshot exige un cambio coordinado de content, backend y consumidores; no debe inferirse después del hecho.

El mapeo predeterminado persona→visita incluye financiador, número, estado SIS y fecha/hora de consulta;
los ocho tipos de atributo forman el contrato canónico compartido con Visitas Activas y FUA. Los overrides
genéricos de `visitAttributeTypes` y `defaultVisitAttributesFromPersonAttributes` pueden agregar campos y
mapeos locales, pero el formulario reinyecta siempre los cuatro atributos y cuatro mapeos canónicos: un
override aislado no puede retirar ni redirigir la cobertura compartida.

Al editar una consulta, el formulario vuelve a leer los atributos persistidos y trata el estado SIS como
marcador de commit. Lo invalida antes de cambiar el bundle, escribe el estado nuevamente al final y usa un
orden asimétrico al cambiar de IAFAS: entrar a SIS confirma primero el financiador para que un fallo posterior
quede visible como SIS pendiente; salir de SIS conserva el financiador anterior hasta limpiar los complementos.
El reintento parte del snapshot actual del servidor y converge sin repetir la actualización clínica.

Después de crear la consulta, la copia persona→visita es no bloqueante e idempotente. Si una escritura
administrativa transitoria falla, el usuario recibe `Reintentar cobertura`; el reintento completa la misma
visita y no crea otra. Antes de intentarla, la UI exige `Get People`, `Get Patients`, `Get Visits`, `Edit Visits`
y `Get Visit Attribute Types`. Si el rol no reúne esa capacidad —o el servidor responde 401/403— la consulta
clínica permanece creada, se deriva la cobertura a Admisión y no se ofrece un reintento imposible. Una cobertura
completa incluida en el POST inicial no necesita esta capacidad posterior. Los resultados determinísticos
—financiador ausente, cobertura incompleta o conflicto SIS—
no entran en un ciclo de reintentos: muestran `Revisar cobertura` y llevan a la sección de seguro del paciente
solo cuando el usuario tiene `app:opciones.registrarPaciente`; sin ese permiso no se ofrece una acción que
terminaría bloqueada. La obligatoriedad del financiador, la derivación automática a Caja y un privilegio
administrativo más específico para editar únicamente cobertura continúan como decisiones pendientes.

Cuando el formulario se abre desde una ruta que exige triaje, la barrera
compatible `requireActiveSisFinancing` significa financiamiento resuelto: acepta
SIS vigente con bundle completo y un financiador no-SIS explícito, incluido
autofinanciamiento. Un financiador ausente o un SIS incompleto, inactivo,
pendiente o no consultado impide ejecutar el callback de cola. Esta regla no
amplía la elegibilidad de FUA.

Al finalizar una consulta elegible para FUA, la prevalidación recorre todas las páginas de encounters de la visita. Solo acepta como diagnóstico principal uno no anulado con código respaldado por mapping CIE-10/ICD-10 o por el nombre `SHORT` del catálogo MINSA, y exige además el código prestacional. Si no puede verificar ambos datos, abre el resumen de consulta y no cierra la visita.

## Taxonomia clinica del resumen del paciente

Los nombres visibles del resumen deben usar lenguaje clinico entendido por los equipos peruanos. Los nombres tecnicos de FHIR son detalles de implementacion. Por ejemplo, FHIR `Condition` puede representar un problema activo, un diagnostico de una atencion o una condicion historica resuelta; eso no obliga a mostrar una seccion llamada `Condiciones`.

### Secciones recomendadas

| Seccion UI                  | Proposito                                                         | Contenido tipico                                                                                        | Mapeo tecnico                                                                          |
| --------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Problemas activos           | Problemas clinicamente relevantes que afectan la atencion actual. | Diabetes, hipertension, asma, desnutricion, embarazo de alto riesgo, enfermedad cronica en seguimiento. | Usualmente FHIR `Condition` con estado activo o recurrente.                            |
| Diagnosticos de la atencion | Diagnosticos registrados para una consulta/encuentro especifico.  | Diagnostico agudo, diagnostico diferencial, diagnostico final, diagnostico CIE-10 de la consulta.       | `Condition`, `Encounter.diagnosis` u observaciones diagnosticas segun soporte backend. |
| Antecedentes                | Historia pasada o informacion contextual relevante.               | Antecedentes patologicos, familiares, sociales, ocupacionales, gineco-obstetricos y otros.              | Puede venir de `Condition`, observaciones, formularios o modelos locales.              |
| Procedimientos y cirugias   | Procedimientos invasivos, quirurgicos o terapeuticos importantes. | Cesarea, apendicectomia, legrado, cirugia de catarata, endoscopia, dispositivos implantados.            | Preferir FHIR `Procedure`; datos legacy pueden venir de formularios u observaciones.   |
| Alergias                    | Alergias e intolerancias.                                         | Alergia medicamentosa, alimentaria, reaccion, severidad/criticidad.                                     | FHIR `AllergyIntolerance`.                                                             |
| Medicamentos                | Medicacion activa y medicacion anterior relevante.                | Prescripciones activas, medicamentos previos, renovaciones.                                             | `MedicationRequest`, `MedicationStatement` u ordenes de medicamentos OpenMRS.          |

### Regla de nombres

Evitar `Condiciones` como titulo principal del resumen. Es correcto tecnicamente en FHIR, pero es demasiado amplio para la UI y puede confundirse con antecedentes.

Usar `Problemas activos` cuando la tarjeta funciona como lista de problemas longitudinales. Si la implementacion actual mezcla problemas activos con condiciones resueltas, separar antes de renombrar todo como antecedentes:

- Problemas activos
- Antecedentes patologicos

Usar `Diagnosticos` solo cuando la seccion muestra diagnosticos de una atencion o una evaluacion clinica. Si el registro de diagnosticos ya vive en consulta externa o en la seccion SOAP/A, no duplicarlo en el resumen salvo como ultimos diagnosticos o diagnosticos relevantes.

Crear una tarjeta separada llamada `Procedimientos y cirugias`. Las cirugias son antecedentes, pero para continuidad de atencion y resumen tipo IPS deben tener visibilidad propia.

### Alineamiento MINSA e IPS

El marco MINSA/RENHICE considera informacion clinica basica a datos relevantes como antecedentes, alergias, diagnosticos anteriores, medicacion, cirugias previas y grupo sanguineo para situaciones de atencion urgente. Ver lineamientos CorePE/RENHICE: https://dyaku.minsa.gob.pe/guides/Lineamientos.html

El resumen tipo IPS prioriza una vista compacta para continuidad de atencion: problemas, alergias, medicamentos, inmunizaciones, procedimientos, resultados e historia relevante. SIH Salus debe seguir esa intencion usando etiquetas clinicas locales.

## Dependencias compartidas

`@openmrs/esm-patient-common-lib` se declara también como dependencia de desarrollo
del workspace. El chart puede proporcionar esta librería compartida en la SPA;
su compilación debe invalidarse cuando cambian sus fuentes, incluidos los campos
solicitados a REST. Una declaración únicamente como peer no registra esa relación
en el grafo de compilación de Turborepo.

La sincronización conserva `stopDatetime` cuando la visita offline ya tiene una fecha de cierre, tanto si está
serializada como texto como si es un `Date`. Para una visita encolada sin cierre se mantiene el cierre al sincronizar.
La consulta fresca de estado vital comparte el `AbortSignal` de la sincronización; cancelarla debe interrumpir esa
lectura antes del POST. Validar cierre, reconexión y cancelación con datos sintéticos en DEV/QLTY antes del rollout.

- `esm-styleguide` para workspaces, action menus y componentes Carbon compartidos.
- `esm-patient-banner-app` para datos visibles del paciente.
- `esm-patient-orders-app`, `esm-fua-app`, `esm-patient-notes-app`, `esm-patient-forms-app`, `esm-patient-list-management-app` y otros módulos que inyectan acciones.
- OpenMRS REST/FHIR segun el widget: visitas, encounters, obs, ordenes, condiciones, alergias, medicamentos, resultados y archivos.

## QA minimo antes de mergear cambios aqui

- Abrir patient summary.
- Expandir y colapsar `Mostrar mas` del banner.
- Abrir left sidebar y verificar traducciones visibles.
- Abrir right sidebar y confirmar acciones principales.
- Iniciar consulta si no hay visita activa.
- Abrir una accion que dependa de visita activa y confirmar que el mensaje sale en el lugar correcto.
- Confirmar que no aparece `Minified React error #130`, pantalla blanca ni `workspace not registered`.
