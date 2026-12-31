# esm-appointments-app

Microfrontend para gestionar la agenda y las citas de pacientes en SIH Salus.

Terminología de dominio: `appointment` = cita, `visit` = consulta y `encounter` = atención clínica.

## Alcance funcional

- Consulta la agenda diaria, el calendario, la carga de trabajo y el historial de citas del paciente.
- Crea, edita, reprograma, cancela y marca citas como ausentes.
- Registra la llegada del paciente. Este flujo puede iniciar una consulta, vincularla con la cita y agregar al paciente a una cola, según la configuración de llegada.
- Finaliza la atención vinculada a una cita o permite regularizar una llegada/cierre inconsistente.
- No reemplaza el registro demográfico, la admisión general, la historia clínica ni la autorización del backend.

## Dependencias e integraciones

El manifest `src/routes.json` requiere:

- `appointments >= 2.1.0` para agenda y citas;
- `queue >= 3.0.0` para el ingreso a colas;
- `webservices.rest >= 2.2.0` para pacientes, personas, consultas y recursos OpenMRS.

La llegada reutiliza el workspace de inicio de consulta de `esm-patient-chart-app` y el workspace de creación de entradas de `esm-service-queues-app`. El inicio de consulta y los workspaces de búsqueda o registro de acompañante deben permanecer en `appointments-window`; así el workspace hijo no reemplaza el flujo de llegada que lo abrió.

## Contrato de privilegios

Los arreglos de privilegios se evalúan con semántica **AND**: el usuario debe tener todos los privilegios enumerados. Los privilegios de edición y finalización son capacidades independientes y no conceden por sí solos el privilegio base de lectura.

| Contexto       | Capacidad                                                                 | Privilegios frontend requeridos                                              |
| -------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Inicio / Citas | Ver agenda, métricas y detalle                                            | `app:home.citas`                                                             |
| Inicio / Citas | Crear, editar, reprogramar, cancelar, marcar ausencia o registrar llegada | `app:home.citas` + `app:home.citas.editar`                                   |
| Inicio / Citas | Finalizar atención o regularizar cierre                                   | `app:home.citas` + `app:home.citas.editar.finalizarAtencion`                 |
| Hoja clínica   | Ver citas del paciente                                                    | `app:hoja.clinica.citas`                                                     |
| Hoja clínica   | Crear, editar o cancelar una cita                                         | `app:hoja.clinica.citas` + `app:hoja.clinica.citas.editar`                   |
| Hoja clínica   | Finalizar la atención                                                     | `app:hoja.clinica.citas` + `app:hoja.clinica.citas.editar.finalizarAtencion` |

La finalización no requiere el privilegio general `...editar`; requiere el privilegio base del contexto y la capacidad específica `...finalizarAtencion`.

### Capacidades adicionales

- `app:appointments.startDate.edit`: permite cambiar la fecha de la cita. Sin este privilegio, el campo permanece de solo lectura.
- `app:appointments.issueDate.edit`: permite modificar la fecha de emisión administrativa. Sin este privilegio, el formulario conserva la fecha original también al construir el payload.
- Buscar un acompañante durante la llegada requiere además `Get People`.
- Registrar un acompañante requiere además `app:opciones.registrarAcompanante` y `Add People`.

Para la llegada de un menor sin consulta reutilizable, búsqueda y registro son rutas alternativas: basta `Get People` **o** el par completo de registro. Si todavía se está cargando la edad, falla la consulta del paciente o la fecha de nacimiento no es válida, el preflight bloquea antes de abrir un workspace que el operador no pueda completar.

El registro de llegada también resuelve primero si debe crear una consulta o reutilizar la activa y aplica únicamente el contrato de esa rama:

- verificar la consulta activa requiere `Get Visits`;
- crear una consulta acepta el mismo contrato alternativo del guard de inicio: `Add Visits`, `app:home.admision` o `app:hoja.clinica.visitas.editar`;
- reutilizarla para vincular la cita requiere `Get Visits`, `Edit Visits` y `Get Visit Attribute Types`;
- enviar a cola requiere los permisos REST nativos de pacientes, ubicaciones, consultas, tipos de atributo, colas y entradas de cola, incluidos `Get Queue Entries`, `Get Queues` y `Manage Queue Entries`;
- la atención directa requiere además `app:hoja.clinica`, porque al terminar continúa en la historia del paciente.

Cuando una regla tiene `requiresTriage`, la consulta debe conservar un financiamiento resuelto antes de crear la entrada: SIS vigente con su bundle completo, o un financiador no-SIS registrado explícitamente. Para una consulta existente se intentan completar únicamente los atributos faltantes desde la afiliación del paciente y luego se vuelve a leer el estado persistido. Un financiador ausente, o un SIS inactivo, pendiente, no consultado o incompleto, mantiene la llegada sin confirmar y deriva el caso a Caja. Al crear una consulta nueva, el formulario recibe el prop compatible `requireActiveSisFinancing` y aplica esta misma barrera antes del callback de cola; el nombre del prop se conserva para no romper consumidores existentes.

Cuando el usuario solo puede ejecutar una de las ramas configuradas, el modal verifica la existencia de una consulta activa antes de habilitar la acción. Una acción no autorizada permanece visible y deshabilitada con un motivo traducido; no abre un workspace que termine en estado de acceso denegado. El ingreso desde Citas no exige el privilegio de navegación `app:home.colasAtencion.editar`: la autorización de la cola se basa en sus capacidades REST y el acceso a Citas ya está protegido por la ruta del modal.

El frontend reconoce los identificadores heredados equivalentes `app:appointments*` y `app:clinical.chart.appointments*` mediante aliases exactos en `@openmrs/esm-api`. Esta compatibilidad no crea una jerarquía: poseer un privilegio hijo no implica poseer el privilegio base.

Los guards de UI controlan visibilidad y acceso a rutas, modales y workspaces. No sustituyen la autorización del backend: los roles OpenMRS todavía deben incluir los permisos REST necesarios para leer o modificar citas, consultas, colas y personas.

## Impresión desde una cita

La tabla de agenda y el menú de citas de la hoja clínica ofrecen **Imprimir datos
de identificación** para el paciente de la fila seleccionada. La acción requiere
lectura de citas en su contexto, `Get Patients` y el privilegio existente
`App: Can generate a Patient Identity Sticker`; no requiere editar la cita ni
cambia su estado. También está disponible en citas finalizadas o canceladas.
Si el paciente del menú no coincide con el de la cita, no se habilita impresión.

El modal `print-patient-identity-modal` pertenece al módulo existente
`esm-patient-label-printing-app` y usa el PDF de `patientdocuments` ya incluido
en la distribución. No añade otra plantilla ni otro OMOD. La opción de mostrar
el botón del banner del paciente sigue siendo independiente. El modal vuelve a
comprobar privilegios y paciente antes de solicitar el PDF; los errores de
acceso, carga o impresión permiten reintentar sin modificar datos.

La aceptación requiere comprobar ambos menús con un perfil de prueba autorizado
y uno sin acceso, el documento del paciente sintético correcto, su formato y el
diálogo de impresión en el navegador del hospital. Las pruebas locales no
certifican el OMOD instalado ni la salida física de la impresora.

## Configuración operativa

- La llegada con un financiador no SIS exige que Admisión confirme manualmente haber revisado el comprobante de Caja. La confirmación no acredita SIS ni ejecuta un cobro. El atributo `arrivalPaymentVisitAttributeTypeUuid` guarda JSON versión 1 con `confirmed`, `financingUuid`, `appointmentUuid`, `confirmedBy` y `confirmedAt`. En visitas nuevas se incluye en el mismo payload; en consultas activas se guarda y relee antes de autorizar el ingreso a cola o la llegada directa. Si cambia el financiador o falla el guardado, se bloquea la continuación. SIS conserva la verificación de cobertura existente.
- Antes de habilitar ese flujo, el paquete de contenido debe instalar el atributo de visita FreeText `090eb9b3-a306-450f-8623-9fc00b8d82fa` (máximo una ocurrencia), definido en `configuration/backend_configuration/attributetypes/arrival_payment.csv` del repositorio de contenido. El modal verifica la configuración antes de abrir el formulario de consulta. El backend conserva su auditoría de creación/actualización; el registro representa una declaración del operador, no una verificación automática contra Caja.
- `appointmentVisitAttributeTypeUuid` vincula la consulta activa con la cita y permite detectar cierres o llegadas que necesitan regularización.
- `appointmentArrivalRules` y `careRoutingContractVersion` determinan el enrutamiento de la llegada. Si la regla válida de servicio y UPSS exige triaje, Admisión muestra «Enviar a triaje» y explica el paso posterior a la cola clínica. Esta indicación conserva los controles de permisos, financiador y acompañante.
- `checkInButton` y `checkOutButton` habilitan las acciones o permiten delegarlas a una URL configurada.
- Las notas de una cita no deben superar 255 caracteres, límite del campo `patient_appointment.comments` del backend.
- La duración ingresada debe ser un número entero entre 1 y 720 minutos (12 horas); el formulario valida el máximo también antes de guardar.
- La UPSS limita los servicios disponibles. El selector de personal y el guardado comparten `providerSchedulingCategoryValidation`: `off` no comprueba la categoría, `warn` permite continuar y muestra una advertencia cuando el prestador seleccionado no tiene una coincidencia activa, y `strict` exige esa coincidencia mediante `providerAttributeTypeUuid`. Los servicios declarados sin especialidad, como enfermería general, obstetricia y farmacia, no imponen una categoría; no se infiere profesión ni autorización por nombre o rol. La habilitación efectiva corresponde al backend y al responsable de la cartera. Las ediciones conservan el prestador previo en `off` y `warn` si sigue disponible; `strict` bloquea una selección incompatible. La asignación es opcional y una cita sin prestador sigue siendo válida.
- Borrar o completar parcialmente la fecha mantiene abierto el formulario y conserva el mes visible del calendario. La fecha debe ser válida antes de guardar.
- La tabla muestra el documento civil como tipo + número (`DNI - …`, `CE - …`, `Pasaporte - …`). El número de HCE y los identificadores internos no se presentan como documentos civiles. La consulta complementaria del paciente distingue carga, ausencia y error; este último ofrece reintento sobre el mismo registro.

## Verificación de consultas activas

La tabla revisa todas las páginas de consultas activas, incluidas las que
comenzaron en días anteriores. Si la edición de una cita de hoy requiere
comprobar que el paciente carece de consulta activa, espera una lectura
completa. Las citas futuras conservan su regla de edición.

Cuando `checkInButton.showIfActiveVisit` está desactivado y la lectura falla,
`Reintentar` repite solo la búsqueda de consultas. La llegada se
registra por separado. Para una cita completada, `Regularizar cierre`
requiere confirmar el vínculo con una consulta activa. Un error al actualizar
la lista impide usar un vínculo guardado en caché para ofrecer esa acción.

La lista y las comprobaciones por paciente de llegada y cierre solicitan
cada página con `cache: 'no-store'`. Así, al perder la conexión, una
descarga anterior no confirma que falte una consulta o que haya terminado.
El cierre conserva la cabecera `Date` del servidor de la última página.

## Fechas del calendario

Una fecha civil sin hora (`YYYY-MM-DD`) se interpreta en la zona local del
navegador, de forma consistente en el calendario, el formulario y su payload.
No se convierte primero a medianoche UTC: en Lima eso cambia la fecha al día
anterior. Un timestamp almacenado con offset conserva su instante al editarlo;
la fecha civil y el timestamp tienen contratos distintos. El fin de una serie
recurrente sigue la misma regla de fecha local cuando no incluye hora.

La cuadrícula conserva el año del mes consultado también en sus celdas vecinas.
Empieza en domingo, como sus encabezados, independientemente del idioma, y
contiene semanas completas. El título del mes y el vínculo a la lista diaria
usan la misma fecha local seleccionada.

[Appointments 2.2.0 devuelve claves `yyyy-MM-dd` en su resumen diario](https://github.com/Bahmni/openmrs-module-appointments/blob/2.2.0/omod/src/main/java/org/openmrs/module/appointments/web/controller/AppointmentController.java#L98).
El frontend conserva esas claves; no las desplaza para compensar diferencias de
zona horaria del servidor. La distribución y el entorno deben tener una zona
horaria coherente con la operación del hospital.

Las regresiones ejecutan explícitamente UTC y `America/Lima`, incluso cuando
el proceso de CI comienza en UTC. Cubren límites de mes/año, año bisiesto,
creación con hora o de día completo, edición de un instante UTC y navegación
del resumen hacia el mismo día. Para cerrar el reporte hospitalario falta
comprobar creación, edición/reprogramación, recarga de calendario/lista y visitas
vinculadas con datos sintéticos en DEV/QLTY y las versiones desplegadas. Las
pruebas locales no acreditan la agrupación de fechas del servidor ni su zona.

## Desarrollo

```bash
yarn workspace @sihsalus/esm-appointments-app test
yarn workspace @sihsalus/esm-appointments-app typescript
yarn workspace @sihsalus/esm-appointments-app build
```

El flujo operativo completo de citas, consultas y colas se describe en [docs/workflows](../../../docs/workflows/README.md).

## Marco normativo

- Ley N.° 26842, Ley General de Salud (Perú).
