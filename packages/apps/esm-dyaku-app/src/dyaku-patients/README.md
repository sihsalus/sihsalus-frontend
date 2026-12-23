# Consulta de pacientes en Dyaku

## Alcance

El módulo consulta `Patient` por HTTP FHIR, de una persona a la vez, y guarda
mediante el REST e IdGen existentes de OpenMRS. No lista pacientes del MINSA ni
importa por lotes. No implementa IPS, acreditación SIHCE, consentimiento RENHICE
ni firma digital. La autorización institucional para importar desde la fuente
configurada debe verificarse por separado.

## Consulta al MINSA

- Solo se envía un DNI completo de ocho dígitos, cuando el usuario pulsa Buscar.
  Un número a medio escribir revelaría búsquedas de otras personas.
- Se consulta `identifier` sin sistema, porque el DNI llega con más de uno. Cada
  registro debe demostrar luego que el número es un DNI.
- Si el MINSA tiene varios registros con ese DNI, el usuario elige. Van primero
  los activos y los más recientes.
- Los registros inactivos solo se comparan.

## Contrato de identidad

- Se acepta un único DNI de exactamente ocho dígitos, sin recortar, quitar
  caracteres ni inferir un dígito verificador. Esta restricción corresponde al
  tipo DNI de SIHSALUS content (`^[0-9]{8}$`), no a una validación de RENIEC.
- Debe estar identificado por el sistema legado
  `urn:oid:2.16.840.1.113883.3.9143.2.1.5`, o por el tipo oficial
  `https://www.gob.pe/minsa/RENHICE/fhir/CodeSystem/IdspersonaPeru` con código `1`.
  Un código `DNI` sin sistema, otro documento o el primer identificador arbitrario
  no bastan. Identificadores DNI contradictorios bloquean el guardado.
- La referencia del tipo oficial es la [guía MINSA
  PacientePe](https://dyaku.minsa.gob.pe/guides/StructureDefinition-PacientePe.html),
  versión de desarrollo `0.1`, publicada el 19 de junio de 2026. Reconocer ese
  código no significa validar todo el perfil ni su vigencia legal.
- La búsqueda local usa `identifier` (exacto por defecto en REST), red fresca y
  rechazo de errores de autenticación; verifica el tipo configurado en la
  respuesta. Solo una lista vacía válida confirma ausencia. Errores, respuestas
  incompletas, paginación pendiente, pacientes anulados, coincidencias parciales,
  otro tipo de documento o múltiples resultados bloquean la escritura. No se elige
  el primer resultado.
- La búsqueda local se repite justo antes de guardar. Si la historia cambió
  mientras el usuario comparaba, no se escribe.
- Un bloqueo temporal en memoria evita guardar dos veces a la vez el mismo DNI en
  esta instancia del navegador. La unicidad entre clientes sigue siendo
  responsabilidad del backend.

## Comparación

- El segundo apellido se lee de la extensión `humanname-mothers-family` de
  `name.family`. Si el MINSA envía los dos apellidos juntos, se separan solo cuando
  no hay duda; los apellidos compuestos se dejan como llegan.
- Mayúsculas, tildes y el código de país del teléfono no cuentan como diferencia.
  La ñ sí.
- Lo que el MINSA no tiene, un sexo desconocido o una fecha incompleta nunca
  reemplazan un dato local.
- Los campos vacíos en SIH.SALUS vienen marcados para llenarse. Reemplazar un dato
  existente exige marcarlo.

## Persistencia y conservación de datos

Al crear se exige nombre, apellido, sexo y fecha de nacimiento completa válida.
Solo después de validar identidad y metadatos se solicita un HCE a IdGen. Una
respuesta inválida de IdGen impide crear al paciente. Si luego falla la creación,
el identificador podría haberse consumido: no se reutiliza ni se intenta revertir
desde el frontend.

Al corregir se envían únicamente los campos marcados, nunca identificadores ni
valores vacíos. El nombre se envía con su UUID y todas sus partes: sin el UUID,
OpenMRS añade otro nombre y lo vuelve el preferido; sin las demás partes, las borra.

El tipo de identificador se consulta antes de crear. `NOT_USED` omite ubicación;
`REQUIRED` usa únicamente el UUID configurado si una consulta confirma que existe
y está activo. Una política desconocida o una ubicación no verificada bloquean
la creación. Los UUID siguen perteneciendo a `config-schema`.

El guardado solo se informa como confirmado cuando REST devuelve éxito y UUID
válido (el mismo en una corrección). Una respuesta fallida o perdida no prueba que
el servidor haya descartado la escritura: no hay reintentos automáticos y la
pantalla vuelve a leer la historia para mostrar lo que quedó guardado. Los errores
visibles son mensajes controlados en español e inglés; no incluyen DNI, nombres,
URL ni errores crudos.

## Validación

Las pruebas usan datos sintéticos y simulan REST y FHIR.

```sh
yarn workspace @sihsalus/esm-dyaku-app test
yarn workspace @sihsalus/esm-dyaku-app lint
yarn workspace @sihsalus/esm-dyaku-app typescript
```

Pendiente antes de desplegar: revisión humana del cambio y pruebas con datos
sintéticos en DEV o QLTY que confirmen las representaciones REST y la conservación
de datos de OpenMRS. Pruebas unitarias y compilación no acreditan interoperabilidad
RENHICE ni autorización para transferir datos desde un servidor real.
