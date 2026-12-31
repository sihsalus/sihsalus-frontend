# Service Queues / Colas de atencion

`Service Queues` tracks visits and waiting times by service. The overview shows:

- The number of active visits.
- The number of patients waiting for a particular service.
- The average number of minutes spent by patients waiting for a service.

The `Active Visits` table shows each visit and its wait time. Starting a visit adds the patient to the queue. The table extension shows the current and previous visits. Staff can change an entry's priority or status, use the bell icon to mark a patient as receiving care, and use the pencil icon to edit an entry.

Amend the following concepts in the configuration schema to get started using the module:

- `defaultPriorityConceptUuid` - concept UUID for `not urgent`.
- `defaultStatusConceptUuid` - concept UUID for `waiting`.
- `finishedServiceStatusConceptUuid` - concept UUID for `service finished`; se usa al completar y derivar el triaje.
- `emergencyPriorityConcept` - concept UUID for `emergency`.

After configuring the concepts, add the services according to the facility setup by clicking the `Add new service` button.

Use `Add new room` to configure rooms by service. `Queue screen` shows patients receiving care in each room.

## Terminologia SIH Salus

- `Service queues` se traduce como `Colas de atencion`.
- `Queue screen` debe mostrarse como `Pantalla de colas` o un nombre operativo mejor definido por el establecimiento.
- `Queue entry` es la posicion/registro del paciente en la cola.
- `Room` puede mapear a ambiente, consultorio o sala segun configuracion local.
- `Service` debe mapear a servicio/UPS cuando aplique.

## Dependencias backend/content

- Conceptos de prioridad y estado configurados en `config-schema`.
- `appointmentTriage` replica únicamente el contrato de enrutamiento que Colas necesita para operar sin cargar el microfrontend de Citas. `config-schema.test.ts` exige que permanezca idéntico al contrato canónico de `@sihsalus/esm-appointments-app`.
- Servicios, rooms y ubicaciones configurados para el establecimiento.
- Visitas activas para pacientes en cola.
- Providers/usuarios asociados cuando se usa asignacion por prestador o room.

La configuración `appointmentTriage` pertenece a Colas y replica únicamente el contrato de enrutamiento necesario; no
carga el microfrontend ni exige el permiso `app:home.citas`. Mientras este contrato termina de cargar, la fila muestra
`Verificando` y no ofrece una acción genérica que pueda confundirse con el triaje.

Después de guardar el triaje y recibir la confirmación del encounter, la entrada se mueve a la cola clínica configurada
para la cita, conserva su prioridad y adopta el estado definido por `defaultStatusConceptUuid` (por defecto,
`Esperando`). El triaje completado no finaliza la atención clínica; `finishedServiceStatusConceptUuid` queda
reservado para cuando el servicio realmente termine.

El formulario de signos recibe el identificador de la consulta de la entrada. La derivación automática requiere
que el guardado confirme el mismo paciente, consulta y tipo de encuentro. Tanto al guardar como al reintentar con
«Enviar a atención», se relee la cita sin caché y se exige que corresponda al paciente, con llegada registrada
(`CheckedIn` o `Arrived`) y una ruta única. La entrada activa releída debe conservar paciente, consulta abierta,
vínculo con la cita, prioridad y cola de origen.
Si no se pueden verificar esos datos, revise la cita y actualice Colas antes de reintentar. Un fallo de derivación
no anula signos ya guardados. Colas informa el resultado del pase y devuelve `{ feedbackHandled: true }`
para evitar una segunda confirmación genérica de Signos. Estas comprobaciones del cliente no son una
transacción con el servidor.

## Contrato RBAC actual

| Capacidad                                                                          | Privilegios frontend acumulativos                                                                                                                                                             |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ver Colas de atención                                                              | `app:home.colasAtencion`                                                                                                                                                                      |
| Buscar un paciente y agregarlo con una consulta activa o a una cola administrativa | `app:home.colasAtencion.editar` + `Get Patients` + `Get Locations` + `Get Visits` + `Edit Visits` + `Get Visit Attribute Types` + `Get Queue Entries` + `Get Queues` + `Manage Queue Entries` |
| Crear una consulta nueva para agregar al paciente                                  | Los anteriores + `Add Visits` + `Get Visit Types`                                                                                                                                             |
| Resolver el acompañante de un menor al crear la consulta                           | `Get People` **o** (`app:opciones.registrarAcompanante` + `Add People`)                                                                                                                       |
| Modificar una entrada de cola                                                      | `app:home.colasAtencion.editar` + `Get Queue Entries` + `Get Queues` + `Manage Queue Entries`                                                                                                 |
| Limpiar todas las entradas                                                         | Los anteriores + `app:home.colasAtencion.limpiar`                                                                                                                                             |
| Administrar servicios de cola                                                      | `app:home.colasAtencion.editar` + `Get Queues` + `Manage Queues`                                                                                                                              |
| Administrar ambientes/rooms                                                        | `app:home.colasAtencion.editar` + `Get Queue Rooms` + `Get Queues` + `Manage Queue Rooms`                                                                                                     |
| Mostrar la acción de triaje y registrar signos vitales                             | `app:home.colasAtencion` + `app:hoja.clinica.signosVitales.editar`; no requiere `app:home.colasAtencion.editar`                                                                               |
| Mover automáticamente el triaje guardado a la cola clínica                         | El backend valida `Manage Queue Entries`; este permiso debe formar parte del rol operativo de triaje                                                                                          |
| Ver el resumen de consulta desde Colas                                             | `app:home.colasAtencion` + `app:hoja.clinica.resumenConsulta`                                                                                                                                 |
| Crear o editar el resumen de consulta desde Colas                                  | `app:home.colasAtencion` + `app:hoja.clinica.resumenConsulta.editar`                                                                                                                          |

Los arreglos anteriores tienen semántica AND. La lectura y la modificación del resumen de consulta están separadas: el usuario puede ver los datos con el privilegio de lectura, pero la acción de crear o editar y el workspace requieren el privilegio de edición.

Los privilegios nativos de Queue/Visit siguen siendo obligatorios donde aparecen en `src/routes.json`; el RBAC de la UI no reemplaza las validaciones del backend.

El launcher exige el conjunto común de lectura y escritura de colas. `Add Visits` y `Get Visit Types` se evalúan dinámicamente después de seleccionar al paciente: solo son obligatorios cuando la UPSS exige consulta y no existe una activa. La ruta hija de inicio de consulta conserva el conjunto completo como segunda barrera. Las ramas que reutilizan una consulta o crean una entrada administrativa no reciben permisos clínicos innecesarios.

Antes de abrir esa ruta hija también se valida la edad. La carga, el error o una fecha de nacimiento inválida fallan de forma cerrada y visible. Para un menor se acepta la búsqueda de una persona existente o el par completo que permite registrarla; si no existe ninguna vía, el formulario de consulta no se abre.

Excepción actual: la extensión `visit-form-queue-fields` declara únicamente privilegios nativos de Queue y no exige `app:home.colasAtencion.editar`. Debe conservarse solo si iniciar una consulta está autorizado para crear su entrada de cola; de lo contrario, hay que alinear ese registro y sus pruebas con la política general de edición.

## Contratos de UI

- El promedio de espera se presenta en minutos, con un máximo de un decimal y
  el separador del idioma de la interfaz. El cero válido se conserva; los valores
  ausentes o no válidos se muestran como `--`. El formato no altera el cálculo ni
  la precisión del valor devuelto por el backend.

- Las lecturas que verifican una transición, cierre o edición de una entrada
  exigen red con `cache: no-store`, incluida cada página de reconciliación. El
  worker de perfil offline instalado respeta esta opción y no sustituye un fallo
  de red por una descarga anterior. Así una lista vacía almacenada no confirma
  que otro operador haya finalizado o trasladado al paciente. El error conserva
  el flujo existente de recuperación; no se repite una escritura confirmada por
  una lectura fresca. Validar actualización coordinada de worker y frontend,
  pérdida de respuesta, reconexión y operadores simultáneos en DEV/QLTY.

- La tabla de pacientes en cola consulta cambios cada 15 segundos mientras la pestaña está visible y hay conexión, y vuelve a consultar al recuperar el foco o la conexión. Conserva los filtros y la última lista completa durante la actualización; solo reemplaza las filas cuando terminaron de cargar todas las páginas. Si falla una página, mantiene la lista anterior y muestra el error mediante el manejo existente. Es actualización periódica, no una suscripción push del backend.
- El resumen de consulta se identifica por la combinación exacta de Encounter Type y Form configurados. Colas muestra primero los diagnósticos nativos activos y usa las observaciones históricas solo como fallback sin duplicarlas.
- El guardado de triaje que queda pendiente en el equipo no mueve al paciente. La transición automática solo se ejecuta después de una respuesta confirmada del encounter; después de sincronizar un triaje offline, refrescar la cola y usar `Enviar a atención`. No borrar la acción offline para forzar el cambio de cola.
- La entrada y la acción de triaje aceptan SIS vigente con bundle completo o un financiador no-SIS registrado explícitamente. Mientras la cobertura está cargando o no pudo leerse, la acción permanece verificando y no afirma que corresponda Caja. Un financiador ausente, o un SIS incompleto, inactivo, pendiente o no consultado, mantiene el bloqueo y la derivación a Caja.
- La visita obtenida para el panel debe incluir UUID y ubicación verificables antes de habilitar la creación o edición. Al cerrar el workspace, el panel vuelve a consultar la visita.
- La pantalla de colas no debe quedar en blanco si faltan rooms o servicios; debe mostrar una configuracion pendiente accionable.
- Si no hay camas, rooms o servicios configurados, el mensaje debe decir que falta configuracion de ubicacion/servicio, no lanzar error generico.
- Las acciones de cambiar estado/prioridad deben fallar de forma visible si no hay conceptos configurados.
- Los nombres de menu deben usar lenguaje final para usuarios clinicos, no nombres internos del paquete.

### Pacientes ingresados hoy

El indicador cuenta una vez a cada paciente con una consulta activa iniciada
hoy, según la fecha local, en la ubicación seleccionada o sus descendientes
de consulta. Solo solicita los UUID de consulta y paciente y la fecha de
inicio. Al cambiar de UPSS se consulta la nueva ubicación.

Durante la carga inicial o si falla una página, el indicador muestra `--`.
En caso de error se muestra también un aviso, incluso si queda una cifra
anterior en la caché. Una lectura completa sin pacientes de hoy muestra `0`.
El indicador solicita cada página de ubicaciones y consultas con
`cache: 'no-store'` para evitar mezclar descargas anteriores con datos actuales.

### Fecha de ingreso a la cola

La tabla general y la vista visual permiten elegir un día, usar `Hoy` o limpiar
la fecha. Inicialmente muestran todas las fechas, incluidas entradas pendientes
de días anteriores. La selección se conserva en `sessionStorage` y se comparte
entre ambas vistas, junto a UPSS, servicio y estado. No se muestra en la tabla
especializada de Emergencia ni en las pantallas de rooms o de una cola concreta.

El filtro consulta `startedOnOrAfter` y `startedOnOrBefore` en el recurso nativo
`queue-entry`: desde las 00:00 locales hasta el último milisegundo del día,
serializados con zona horaria. Cada página pertenece a esa consulta; no se
filtran fechas en el cliente. `startedAt` es el inicio vigente de la entrada de
cola, que el backend puede actualizar durante una transición; no es la fecha
de creación de la persona ni de la consulta. Se requiere Queue >=3.1.0-sihsalus.1 (incluye 3.1.0 estable y posteriores); el
contrato se verificó en `3.1.0-sihsalus.1`, fuente `fb6de2acbf31b4dd50e518f74badf28163d6e67d`.

El contador de espera y el promedio nativo de cola reciben el mismo día. UPSS
filtra la lista y el conteo mediante la regla operativa del triaje compartido; el
promedio se consulta por servicio (o todas las colas) y fecha, en todas las UPSS,
como indica su etiqueta y explicación. No se envía `queue.location` como si fuera
la UPSS operativa de triaje. El promedio sigue calculándose en el servidor sobre
entradas finalizadas; no estima tiempos clínicos ni la espera todavía abierta. El contador de consultas ingresadas conserva su
alcance explícito de hoy. El filtro no modifica el alcance de `Limpiar todas las
entradas`, sus permisos ni su confirmación. Las mutaciones y transiciones de
cola mantienen sus contratos.

La aceptación en DEV/QLTY queda pendiente: usar entradas sintéticas de días
adyacentes y cercanas a medianoche, comprobar tabla/vista visual/indicadores,
mantener UPSS/servicio/estado, limpiar la fecha, simular vacío/error y retirar los
datos propios. Las pruebas locales no acreditan persistencia ni permisos remotos.

Capturas del control con componentes y CSS reales en un fixture local aislado,
metadatos sintéticos y sin API clínica: [móvil](docs/images/queue-entry-date-mobile.png)
y [escritorio](docs/images/queue-entry-date-desktop.png). No representan DEV/QLTY.

### Descripción de ambientes

El acceso `Agregar nueva sala de servicio` desde las métricas de Colas abre el
mismo formulario de Administración para crear ambientes. La edición desde
Administración reutiliza ese formulario y carga la descripción existente.
Ambos envían `name`, `description` y `queue.uuid` al recurso REST `queue-room`
del módulo Queue ya instalado; la edición conserva el UUID del ambiente.
Después de guardar, se actualizan las consultas de ambientes. Si falla la
escritura, el formulario conserva los valores para corregir o reintentar.

Se mantiene un único registro Workspace2 y una única implementación del
formulario y del recurso. Los permisos acumulativos de ambientes no cambian;
el acceso de métricas conserva además `Emr: View Legacy Interface`.

Validar en DEV/QLTY con un ambiente sintético: crear desde Colas con descripción,
recargar Administración, editar la descripción y volver a consultar; comprobar
el rechazo con un rol sin `Manage Queue Rooms` y retirar el ambiente de prueba.
Las pruebas locales cubren el payload de creación/edición, la carga del valor
existente, los errores y la navegación; no demuestran persistencia en el backend.

## Flujo obstétrico

`obstetricCare.enabled` habilita las acciones en `config/frontend.json`. Los UUIDs
pertenecen al contrato de content; no se deduce la especialidad por nombres:

- Consulta externa: la cita de atención ambulatoria por obstetra pasa por el
  triaje existente y permanece en la cola compartida de Consulta Externa. La
  acción `Atender Obstetricia` requiere el vínculo persistido con esa cita y el
  triaje guardado en el servidor. Las coincidencias aproximadas por fecha no
  habilitan esta acción. Una atención sin cita conserva las acciones generales.
- Centro Obstétrico: usa su cola propia, incluso cuando la consulta proviene de
  Hospitalización o Emergencia. El filtro UPSS usa la ubicación de la cola
  receptora; solo el triaje compartido usa la UPSS de la consulta. No exige una
  cita, el triaje ambulatorio ni su barrera de financiamiento.

`Atender Obstetricia` verifica paciente, consulta activa única y estado antes de
pasar a Atendiéndose y abrir el dashboard materno autorizado. Conserva la cola y
prioridad, y reutiliza la reconciliación existente si se pierde una respuesta.
`Continuar atención obstétrica` no crea otra transición. El acceso necesita
sesión autenticada, lectura de historia y colas, permisos nativos de pacientes,
consultas y edición de entradas, y lectura/edición del panel materno elegido.
La rama ambulatoria también necesita `View Appointments`. Las acciones se
deshabilitan sin conexión; un triaje pendiente de sincronización no las habilita.

Si la visita vinculada ya está cerrada, se comprueban su identidad, el estado
vital y la ausencia de otra visita activa mediante lecturas sin caché. Un
usuario con capacidad de iniciar consultas recibe el diálogo nativo para abrir
una consulta nueva en el panel obstétrico autorizado. Debe confirmar y guardar
el formulario habitual; esta acción no reabre la visita anterior, no transfiere
su entrada de cola ni modifica la orden de interconsulta. Sin esa capacidad se
indica que debe intervenir un usuario autorizado. Una lectura fallida, una
identidad inconsistente u otra visita activa no habilitan la recuperación.

La comprobación previa no bloquea escrituras concurrentes de otros usuarios;
la creación conserva la validación, autorización y reconciliación del formulario
y backend existentes. Validar en QLTY con datos sintéticos la nueva visita,
la atención obstétrica y la conservación de la interconsulta antes de desplegar.

`Finalizar en cola` pide confirmación y cierra únicamente la entrada operativa.
El guardado clínico, finalización de la cita, cierre de consulta y egreso materno
conservan sus flujos existentes. El acceso requiere que `esm-salud-materna-app`
esté incluido en el SPA; cada formulario mantiene sus permisos y requisitos.

La validación remota debe cubrir ambos recorridos con pacientes sintéticos:
llegada y triaje, traslado desde Hospitalización/Emergencia, guardar y recargar
el formulario, continuar y finalizar en cola, falta de permisos, consulta
cerrada o múltiple, fallo de red y reintento. La revisión de código no demuestra
que el content, los roles ni los formularios estén instalados en DEV/QLTY.
Para deshabilitar las acciones nuevas, establecer `obstetricCare.enabled=false`;
las entradas y acciones generales de cola se conservan.

## Vista visual de colas

### Pérdida de conexión y recuperación

- La vista indica `Sin conexión` y muestra como referencia las últimas entradas
  completas cargadas para los filtros actuales. Advierte que pueden haber
  cambiado; los contadores quedan sin confirmar. Si todavía no se cargaron
  entradas, la desconexión no se presenta como una cola vacía.
- `Actualizar cola` vuelve a consultar las entradas y la configuración de
  servicios y estados. Se deshabilita sin conexión y durante la actualización.
  Los avisos y el control también aparecen dentro de la pantalla completa.
- La lectura compartida de entradas mantiene activa su consulta SWR para
  recuperar los datos al reconectar. Los errores se eliminan al completar una
  lectura correcta. Servicios y estados también se vuelven a consultar al
  reconectar; si el servidor sigue inaccesible, se puede reintentar con el botón.
- Cada actualización de entradas solicita todas las páginas al servidor con
  `cache: no-store`. Solo sustituye el resultado anterior cuando termina la
  lectura completa. Un fallo en una página no mezcla resultados antiguos con
  nuevos ni conserva entradas de otro servicio al cambiar el filtro.
- La recuperación de lectura beneficia también a las tablas y los indicadores
  que consumen `useQueueEntries`. La vista visual oculta las entradas anteriores
  ante una respuesta de acceso denegado (401/403).
- Esta vista usa la memoria de la sesión abierta; no prepara una descarga
  persistente de la cola para recargarla sin conexión. Las transiciones de
  pacientes y la sincronización del triaje conservan sus contratos existentes.

Validar con datos sintéticos en DEV/QLTY: carga inicial sin conexión, corte
durante una descarga de varias páginas, reconexión, error del servidor con el
navegador conectado, cambio de filtros y actualización desde Emergencia. La
prueba local de recuperación usa SWR real con respuestas sintéticas; no sustituye
la aceptación del worker y el backend del entorno.

### Presentación y pantalla completa

- `Volver a la tabla de colas` está al pie del tablero, después del flujo de
  atención. Conserva los filtros compartidos de UPSS, servicio y estado.
- `Pantalla completa` amplía únicamente el tablero mediante la API de pantalla
  completa del navegador. La cabecera conserva el contador, un resumen de los
  filtros activos y el botón para salir. También se puede salir con `Esc`;
  al cambiar de modo, el foco vuelve al control de pantalla completa.
- La ampliación conserva las entradas y su orden, las actualizaciones, los
  enlaces existentes y las autorizaciones de la ruta. Es una vista para el
  personal autorizado; no convierte el tablero en una pantalla pública ni
  anonimiza los datos que ya muestra.
- Si el navegador no admite pantalla completa, el control queda deshabilitado
  con una explicación. Si rechaza la solicitud, aparece un mensaje seguro dentro
  del tablero y se conserva el modo actual.
- Las columnas muestran completos los nombres de estado y conservan los enlaces
  a pacientes accesibles con teclado. En pantalla completa, las listas usan el alto disponible
  con desplazamiento independiente. El indicador de actualización ocupa su propio
  espacio junto a los controles, sin superponerse al contador.
- Durante la carga o ante un error de entradas o estados, el contador indica que
  no está disponible. Una lectura fallida de estados no se presenta como una cola
  vacía. Se conservan los filtros clínicos y las reglas de transición de colas.
- Validación mínima: pruebas de renderizado, filtros, carga/error, entrada/salida
  de pantalla completa, rechazo del navegador y disponibilidad de la API; smoke
  de navegador con datos sintéticos para dimensiones, desplazamiento, foco y
  salida mediante botón/Escape. La validación contra DEV/QLTY se registra aparte.

Capturas con datos sintéticos en un fixture local del componente:
[vista normal](docs/images/visual-queue-normal.png),
[pantalla completa](docs/images/visual-queue-fullscreen.png) y
[aviso sin conexión](docs/images/visual-queue-offline-fullscreen.png).

## Riesgos conocidos

- Configuracion incompleta de conceptos produce errores dificiles de diagnosticar.
- El modulo mezcla ubicacion, servicio, room y prestador; documentar el modelo usado por cada establecimiento antes de desplegar.
- La pantalla de colas puede depender de datos de backend que no existen en ambientes nuevos.
