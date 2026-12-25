# esm-patient-orders-app

Provides the order basket for the OpenMRS 3 Patient Chart. It provides a hub for accessing
Medication orders, lab orders, and the like in the Patient Chart Workspace.

## Rol dentro de SIH Salus

Este modulo es el punto de entrada de ordenes clinicas dentro del patient chart. En SIH Salus debe cubrir, como minimo:

- ordenes de medicamentos;
- ordenes de laboratorio;
- ordenes de imagenes medicas;
- ordenes de inmunizacion;
- ordenes de interconsulta.

Las ordenes son datos clinicos y deben asociarse a una visita/consulta activa y a un proveedor clinico vinculado a la sesion. Si falta cualquiera de los dos, la UI debe bloquear la accion y explicar el requisito sin intentar atribuir la orden a otra persona.

## Contratos de UI

- Todas las tarjetas de orden deben usar el mismo layout visual: titulo, contador, icono, accion `Agregar` y estado deshabilitado si aplica.
- El mensaje `Se requiere una consulta activa para realizar ordenes` debe mostrarse arriba del workspace o cerca de la accion bloqueada, no perdido al final del panel.
- Los iconos deben estar presentes o, si se deshabilitan, debe hacerse de forma consistente para todas las ordenes.
- No debe aparecer `t is not a function`; los helpers y componentes que renderizan mensajes deben recibir `t` o usar `useTranslation` localmente.
- Los nombres de orden deben ser consistentes en plural: `Ordenes de laboratorio`, `Órdenes de imágenes médicas`, etc.
- La etiqueta configurada en `orderTypes` se reutiliza en la canasta, el buscador y el historial, incluidos filtros, detalles e impresión. `Medical imaging orders` se traduce como `Órdenes de imágenes médicas`; el UUID del tipo de orden existente se conserva aunque el backend lo denomine `Radiology Order`.
- Imágenes médicas abarca las modalidades que permita el catálogo institucional, incluidas ecografías. Esta denominación no provisiona estudios ni conecta las órdenes clínicas con las solicitudes DICOM de `esm-patient-imaging-app`. La ejecución y el informe requieren su propia validación de backend/content.
- El catálogo de imágenes sale de cinco secciones de procedimientos del MINSA que publica `sihsalus-content`: 1.4.1, 1.4.2, 1.4.5, 1.4.6 y 1.6.12 (Doppler vascular). Sus nombres no tienen sinónimos, así que `searchEquivalences` relaciona lo que se escribe a diario con el nombre del catálogo (`radiografía` con `examen radiológico`). Quite una equivalencia cuando la terminología publique ese sinónimo.
- `requireDiagnosis` pide el diagnóstico presuntivo de la solicitud (NTS 139-MINSA/2018/DGAIN, formato 14.1). Se propone el de la consulta activa, el profesional puede corregirlo y se guarda en `orderReasonNonCoded`. Sin diagnóstico, la orden queda incompleta y no se puede firmar.
- La prioridad elegida viaja como marca interna dentro de `instructions`, porque el core solo guarda tres urgencias. Use `splitOrderPriority` y `withOrderPriority` de `esm-patient-common-lib`; la marca no debe verse en ninguna pantalla ni documento.
- La tarjeta de interconsultas abre `request-interconsulta-workspace` como child workspace de la canasta. El formulario agrega la solicitud a la canasta; no la publica antes de que el profesional use `Firmar y cerrar`.
- El formulario de interconsulta distingue un consultorio/servicio local de un especialista externo o remoto. La segunda opción sigue siendo una orden de interconsulta y no inicia referencia, contrarreferencia ni traslado.
- Cada agrupación de órdenes generales registra su transformador con el `careSettingUuid` configurado. El transformador también acepta el `careSetting` conservado en una orden y bloquea el envío si ninguno está disponible; nunca debe publicar una orden clínica sin ámbito asistencial.
- El historial lee todas las páginas de las órdenes del paciente, y busca, filtra, ordena e imprime en el navegador. No se delegue en los filtros del servidor: con `status` u `orderType` empieza por las órdenes más antiguas, ignora las fechas o deja fuera las que ya terminaron.
- El estado sale de `getOrderState`. Una orden reemplazada, descontinuada o vencida ya no está pendiente, aunque ningún servicio le haya puesto estado. Solo una orden pendiente ofrece cambios.
- Los cambios de un medicamento van al grupo `medications` de la canasta, que es el que muestra y prepara `esm-patient-medications-app`; los de las demás órdenes, al UUID de su tipo. Un grupo sin preparador impide firmar toda la canasta.
- Un examen se cancela con su motivo, que lee el servicio que iba a atenderlo. Un medicamento no se cancela así: seguiría entre los activos. Se descontinúa desde la canasta, como en `esm-patient-medications-app`.
- Se imprimen todas las órdenes que coinciden con los filtros, no solo la página visible, en la hoja compartida `ClinicalReport`. `medicalRecordIdentifierTypeUuid` indica qué identificador del paciente es el número de historia clínica.
- Al modificar medicamentos desde el historial general, el borrador conserva `urgency`, la fecha programada y la ausencia de una unidad de duración. La frecuencia codificada se conserva de forma independiente: una orden STAT diaria no se convierte en dosis única. La configuración y validación de dosis única pertenecen a `esm-patient-medications-app`.

## Dependencias backend/content

- Conceptos/tipos de orden configurados para cada familia de orden.
- Care settings y order types configurables desde `config-schema`.
- Visita activa disponible desde patient chart.
- Exactamente un Provider activo vinculado a la persona de la cuenta clinica que firma la orden.
- Laboratorio, farmacia, imagenes medicas, inmunizacion e interconsulta pueden depender de modulos backend distintos.
- La interconsulta usa por defecto el concept set `Tipo de Servicio` (`4bf3f465-…`) y el workspace de `esm-interconsultas-app`; ambos siguen siendo configurables.
- Integraciones opcionales con stock/billing/FHIR deben degradar sin romper el workspace.

### Disponibilidad de medicamentos

`stockAvailability.enabled` habilita un indicador de solo lectura para medicamentos usando directamente el endpoint
de inventario de `stockmanagement`. `stockAvailability.dispensingLocationUuid` es obligatorio y delimita la farmacia
consultada. El flujo no depende de `fhirproxy`, no reserva unidades y no descuenta existencias.

- Una fila administrada con saldo positivo muestra `Disponible en inventario`.
- Una fila administrada con saldo cero muestra `Agotado`.
- Un medicamento aún no incorporado a Stock, un módulo ausente o un error de consulta no se presentan como agotado;
  el indicador se oculta para evitar una conclusión clínica falsa.
- Los lotes vencidos se excluyen de la disponibilidad.

El usuario clínico necesita los privilegios backend de lectura de artículos y de cantidades en ubicaciones de
dispensación. La UI nunca debe ampliar ese acceso ni mostrar saldos de otra ubicación.

## Contrato RBAC actual

| Capacidad                                                    | Privilegio frontend                      |
| ------------------------------------------------------------ | ---------------------------------------- |
| Ver el dashboard y el historial de órdenes                   | `app:hoja.clinica.ordenes`               |
| Abrir los workspaces para crear o modificar órdenes          | `app:hoja.clinica.ordenes.editar`        |
| Mostrar y abrir la ventana v2 de la canasta                  | `app:hoja.clinica.canastaOrdenes`        |
| Modificar o descontinuar una orden de medicamento            | `app:hoja.clinica.medicamentos.editar`   |
| Modificar o cancelar una orden general o de laboratorio      | `app:hoja.clinica.ordenes.editar`        |
| Completar el formulario específico de interconsulta          | `app:hoja.clinica.interconsultas.editar` |

El workspace `test-results-form-workspace` ya no está registrado por este paquete. La captura de resultados no debe documentarse ni asignarse mediante `app:hoja.clinica.resultados.editar` como si fuera una capacidad activa de Patient Orders.

El formulario compartido de resultados usado por Laboratorio conserva la observación
si falla únicamente la finalización de su orden. Mientras guarda, y mientras la
orden tenga un resultado persistido pendiente de completar, todos los valores y
comentarios quedan en solo lectura. La acción `Completar orden` reintenta únicamente
la transición de estado, sin crear otra observación ni descartar ediciones. Para
corregir un resultado se debe completar la orden y volver a abrirla; un panel admite
la revisión de una sola observación por guardado. La validación en DEV/QLTY debe
cubrir fallo parcial, reintento fallido/exitoso, reapertura, valores cero y comentarios.

El límite de una observación por guardado cuenta cambios reales respecto al resultado
persistido, no campos que se tocaron y luego se devolvieron a su valor original.
Se comparan valores numéricos normalizados (incluido cero), UUIDs de respuestas
codificadas y texto/comentarios sin eliminar espacios significativos. Deshacer una
edición no debe impedir guardar la única corrección restante del panel.

Si no se puede cargar el concepto o el resultado previo, el formulario bloquea
el guardado y permite reintentar la lectura. Una orden completada sin observación
persistida tampoco habilita una corrección vacía; durante la carga inicial no se
puede guardar.
Una corrección guardada refresca las órdenes y las representaciones del encuentro
utilizadas por la bandeja y sus comentarios, además de la observación editada.

Toda acción del historial termina en la canasta, así que también exige `ordenes.editar` y `canastaOrdenes`: con menos, el menú de la orden no se muestra. No debe interpretarse la visibilidad del comando como autorización end-to-end.

Los guards de UI no autorizan la mutación en el backend. Los roles todavía necesitan los privilegios OpenMRS de Orders y la visita/encounter válidos para la operación.

Los detalles de una orden de laboratorio incluyen el slot `lab-order-pdf-attachments-slot` después de sus resultados
estructurados. El documento PDF es suplementario: no reemplaza resultados, no completa ni aprueba la orden y sólo
puede asociarse cuando la orden, el encounter y el paciente ya tienen UUID persistidos.

## TODO backend/permisos/auditoria

- Validar `ChargeItemDefinition` contra el `fhir2 >= 1.2` ya declarado cuando el hook de precio esté habilitado.
- Probar Order Basket contra backend actualizado con medicamentos, laboratorios y ordenes generales reales.
- Validar que los nombres de child workspaces sigan siendo configurables para integraciones externas como Ward y Dispensing.
- Granularizar, si la política lo requiere, creación, modificación y descontinuación/cancelación; actualmente comparten `app:hoja.clinica.ordenes.editar`.
- Cubrir el flujo completo de modificación de medicamentos con una prueba de autorización.
- Proteger explícitamente las extensiones de precio, stock y resultado de laboratorio, y retirar cualquier resto de código del workspace de resultados eliminado.
- Agregar eventos auditables para crear/modificar/cancelar orden y para consultar precio/stock de insumos.
- Definir fallback cuando `billing` no esté instalado: ocultar la extensión, mostrar dato no disponible o desactivar la acción.

### Medication draft start dates

The medication editing entry point marks the default current date on renew/revise
as implicit (`startDateIsExplicit: false`), matching the medications application.
A discontinuation retains its historical date. The medications payload preparer
omits an implicit activation date even when a draft crosses midnight; explicit
and older unmarked dates retain their existing validation contract.
