# esm-terapia-fisica-app

Atenciones de terapia física en la hoja clínica del paciente (`Terapia Física`).

## Qué hace

- La página muestra las atenciones registradas con los formularios de `forms`, de la más reciente a la más antigua, y deja filtrarlas por formulario. Las respuestas se leen al abrir una fila.
- Los formularios se configuran por su nombre publicado, porque cada versión tiene otro UUID. Una atención se corrige con la versión que la registró.
- Registrar exige una consulta activa.

La lista es `FormEncounters`, de `@openmrs/esm-patient-common-lib`; un cambio en ella también llega a Psicología y a Seguimiento de casos.

## Falta el formulario

`sihsalus-content` define el tipo de atención `Terapia física` (`465a92f2-baf8-42e9-9612-53064be868e8`), pero no un formulario. Por eso `forms` está vacío y la página dice que no hay con qué registrar, en vez de ofrecer uno que no abre. Cuando se publique, basta con agregarlo:

```json
{
  "@sihsalus/esm-terapia-fisica-app": {
    "forms": [{ "title": "Sesión de terapia física", "formUuid": "Nombre publicado del formulario" }]
  }
}
```

## Permisos

| Acción                          | Permiso                                 |
| ------------------------------- | --------------------------------------- |
| Ver la página                   | `app:hoja.clinica.terapiaFisica`        |
| Registrar, corregir y eliminar  | `app:hoja.clinica.terapiaFisica.editar` |

El permiso de la interfaz no sustituye la autorización del backend.
