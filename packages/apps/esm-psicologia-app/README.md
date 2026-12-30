# esm-psicologia-app

Atenciones de psicología en la hoja clínica del paciente (`Psicología`).

## Qué hace

- La página muestra las atenciones registradas con los formularios de `forms`, de la más reciente a la más antigua, y deja filtrarlas por formulario. Las respuestas se leen al abrir una fila.
- Los formularios se configuran por su nombre publicado, porque cada versión tiene otro UUID. Una atención se corrige con la versión que la registró.
- Registrar exige una consulta activa.
- Ofrece los cuatro formularios que publica `sihsalus-content`: evaluación psicológica integral (`PSIC-001`), plan de atención individualizado (`PSIC-002`), sesión de intervención psicológica (`PSIC-003`) y tamizaje de salud mental (`PSIC-004`).

La lista es `FormEncounters`, de `@openmrs/esm-patient-common-lib`; un cambio en ella también llega a Terapia física y a Seguimiento de casos.

## Permisos

| Acción                          | Permiso                              |
| ------------------------------- | ------------------------------------ |
| Ver la página                   | `app:hoja.clinica.psicologia`        |
| Registrar, corregir y eliminar  | `app:hoja.clinica.psicologia.editar` |

El permiso de la interfaz no sustituye la autorización del backend.

## Límites

- Los formularios de salud mental de otros programas (`CRED-011`, `OBST-014`) se leen en sus propias páginas y en Consultas; se pueden sumar a `forms`.
