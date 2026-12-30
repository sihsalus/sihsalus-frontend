# esm-seguimiento-casos-app

App orientada al seguimiento clínico de VIH.

Terminología de dominio: visita = consulta, encounter = atención, appointment = cita.

## Marco normativo
- Ley N.° 26626, norma peruana vinculada a la atención del VIH y SIDA.

## Límites funcionales
- Soporta flujos especializados de atención y seguimiento de VIH.
- Organiza casos, clínicas especializadas y vistas clínicas relacionadas.
- No gestiona atención general no vinculada al dominio VIH.
- No reemplaza módulos de farmacia, laboratorio o hospitalización.

## Integraciones
- APIs clínicas y recursos de seguimiento especializado.
- Componentes de caso, panel y clínicas especializadas.
- Dependencias compartidas de navegación, estado y configuración.

## Traducciones y navegación
- El nombre visible del módulo debe ser `Monitoreo y seguimiento de casos`.
- En el patient chart, el item relacionado debe mostrarse traducido; keys como `caseMonitoringEncounters` no deben llegar a UI.
- Las rutas internas pueden seguir usando `case-monitoring`, pero el usuario final no debe ver nombres técnicos.

## Lista de seguimientos en Home
- Muestra los pacientes que sigue la persona que inició sesión, con los más recientes primero. Un seguimiento es una relación de OpenMRS en la que esa persona es A y cuyo lado B se llama `Paciente` en content (hoy `Doctor` y `Agente Comunitario`). Sus relaciones familiares no son seguimientos y no se listan.
- El formulario ofrece como rol del responsable esos mismos tipos. Si content no define ninguno, lo dice y no permite guardar.
- La relación solo guarda el responsable, el paciente, el rol y las fechas de inicio y fin; el formulario no debe pedir datos que el backend no conserva.
- La lista distingue entre cargar, fallar, no tener seguimientos y no encontrar coincidencias; la búsqueda permanece visible aunque nadie coincida.

## Seguimiento en la hoja clínica
- Los formularios se configuran por nombre (`caseManagementForms`), porque cada versión de un formulario tiene otro UUID. Solo se ofrecen los que el servidor tiene publicados y que corresponden a la edad del paciente.
- La lista muestra las atenciones registradas con cualquier versión de esos formularios. Una atención se edita con la versión que la registró y sus observaciones se leen recién al abrirla. La lista es `FormEncounters`, de `@openmrs/esm-patient-common-lib`.
- Registrar un seguimiento exige una consulta activa.
- Si content no tiene el formulario, la página lo explica a quien puede registrar y no ofrece la acción. Es el caso actual de `Pérdida de seguimiento`: content no define su formulario ni su tipo de atención, y ambos se configuran con `formsList.defaulterTracingFormUuid` y `defaulterTracingEncounterUuid`.

## Dependencias backend/content
- Relaciones/casos modelados en OpenMRS según el flujo clínico de seguimiento.
- Conceptos y forms del programa especializado.
- Permisos para ver, crear, cerrar o modificar seguimientos.
- Integraciones con laboratorio, farmacia o citas sólo si el backend/content correspondiente está instalado.

## Contrato RBAC actual

| Superficie | Lectura | Modificación |
| --- | --- | --- |
| Gestión de casos desde Home | `app:home.seguimientoCasos` | `app:home.seguimientoCasos.editar` |
| Atenciones de seguimiento en la hoja clínica | `app:hoja.clinica.seguimientoCasos` | `app:home.seguimientoCasos.editar` |
| Pérdida de seguimiento en la hoja clínica | `app:hoja.clinica.perdidaSeguimiento` | `app:hoja.clinica.perdidaSeguimiento.editar` |

Crear/cerrar relaciones y crear, editar o eliminar atenciones de seguimiento comparten actualmente `app:home.seguimientoCasos.editar`, incluso cuando la acción nace en la hoja clínica. El privilegio anterior `app:hoja.clinica.seguimientoCasos.editar` ya no forma parte del contrato implementado. Si se necesita separar Home y chart, debe reintroducirse como una política nueva con guards y pruebas, no asumirse por la estructura del nombre.

Los permisos frontend no sustituyen la autorización backend sobre relaciones, encounters y observaciones.

## Límites y riesgos
- No es un módulo genérico de gestión de casos para todo el hospital; su alcance actual es seguimiento especializado.
- No debe duplicar órdenes, resultados, farmacia ni citas. Debe enlazar o consumir esos módulos.
- Si el content package no tiene conceptos/forms del programa, el módulo debe degradar con mensaje de configuración pendiente.
