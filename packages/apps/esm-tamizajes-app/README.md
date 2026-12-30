# esm-tamizajes-app

Tamizajes de un paciente, de cualquier programa, en una sola página de la hoja clínica (`Tamizajes`), y su acceso desde Inicio.

## Qué hace

- La página muestra los tamizajes registrados con los formularios de `forms`, del más reciente al más antiguo, y deja filtrarlos por formulario. Las respuestas se leen al abrir una fila.
- Ofrece registrar los que no pertenecen a un programa: cáncer de cuello uterino (`CANCER-001`) y de mama (`CANCER-002`), solo a mujeres, y salud mental (`PSIC-004`). Si el sexo no está registrado, los ofrece todos.
- Los de gestantes (`OBST-013` a `OBST-015`) y los de niños (`CRED-001`, `CRED-010`, `CRED-011`, `CRED-017`, `CRED-020`, `CRED-021` y la ficha de la página 37) llevan `listedOnly`: se leen aquí y se registran en la página de su programa.
- Los formularios se configuran por su nombre publicado, porque cada versión tiene otro UUID. Un tamizaje se corrige con la versión que lo registró.
- Registrar exige una consulta activa.

La lista es `FormEncounters`, de `@openmrs/esm-patient-common-lib`; un cambio en ella también llega a Psicología, Terapia física y Seguimiento de casos.

## Permisos

| Acción                         | Permiso                             |
| ------------------------------ | ----------------------------------- |
| Abrir Tamizajes desde Inicio   | `app:home.tamizajes`                |
| Ver la página del paciente     | `app:hoja.clinica.tamizajes`        |
| Registrar, corregir y eliminar | `app:hoja.clinica.tamizajes.editar` |

El permiso de la interfaz no sustituye la autorización del backend: quien no puede ver un tipo de atención no recibe sus tamizajes.

## Límites

- `sihsalus-content` no publica formularios de tamizaje de VIH fuera del embarazo, de tuberculosis, de diabetes ni de riesgo cardiovascular. Cuando existan, se suman a `forms`.
- La página muestra lo registrado. No calcula a quién le falta un tamizaje ni si ya le toca.
