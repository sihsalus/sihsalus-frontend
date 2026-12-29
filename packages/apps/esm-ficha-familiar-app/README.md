# esm-ficha-familiar-app

App para la ficha familiar y el contexto relacional del hogar.

Terminología de dominio: visita = consulta, encounter = atención, appointment = cita.

## Marco normativo

- Ley N.° 29733, Ley de Protección de Datos Personales (Perú).

## Límites funcionales

- Gestiona relaciones familiares, parentescos y listas de contactos asociados al paciente.
- Expone vistas para historia familiar y relación entre miembros del núcleo familiar.
- Los hijos vinculados se muestran en la tabla existente de Historia familiar / Familia,
  junto con los demás familiares. La misma fila muestra nombre, parentesco, edad y fecha
  de nacimiento; el nombre abre la historia clínica cuando el familiar es un paciente.
  Las fechas estimadas se identifican como tales y las ausentes o inválidas indican
  «No disponible». No se infieren fechas a partir de la edad.
- Crea familiares nuevos como `Person`, sin HCE ni identificadores de paciente. Convertir posteriormente
  esa persona en paciente pertenece al flujo explícito de registro y debe conservar el mismo UUID.
- No administra el registro clínico general ni procesos de facturación o farmacia.
- No cubre programación de citas ni hospitalización.

## Integraciones

- REST OpenMRS `person`, `patient` y `relationship`; la búsqueda combina personas y pacientes, mientras
  que la creación de un familiar usa exclusivamente `person`.
- La lectura existente de `relationship` solicita también `birthdate` y `birthdateEstimated`
  de ambas personas. La fecha se presenta como día calendario, sin desplazarla por la
  zona horaria del navegador ni sustituirla por «Hoy». No agrega consultas por familiar.
- Person attributes para teléfono, estado civil y atributos protegidos del flujo PNS. OpenMRS rechaza a la
  persona completa cuando recibe un atributo que no conoce: el formulario de contactos consulta
  `personattributetype` y solo pregunta y envía los que existen.
- Las listas y los formularios usan las piezas compartidas de `@openmrs/esm-patient-common-lib`
  (`ListPage`, `FormPanel`, `SearchPicker` y `RemovalModal`).
- Configuración de dashboard y rutas del módulo.

El tipo de relación de `sihsalus-content` nombra los dos lados (`Madre/Hijo`). El formulario ofrece lo que el
familiar es del paciente y, cuando dos tipos le dan el mismo nombre, dice también qué es el paciente. OpenMRS no
permite cambiar de lado a una persona: para corregirlo se quita la relación y se agrega otra.

Agregar, editar y quitar requieren `app:hoja.clinica.fichaFamiliar.editar`; sin ese permiso los botones no
aparecen. La autorización real corresponde al backend.

Si la persona se crea pero falla el guardado de la relación, el formulario conserva su UUID para
reintentar sin crear un duplicado. El frontend no elimina, invalida ni promueve automáticamente esa
persona durante la recuperación, y bloquea la reedición demográfica en ese reintento porque esos
datos ya fueron persistidos.

## TODO content/backend

- Validar en QLTY que todos los UUIDs de `familyRelationshipsTypeList`, `pnsRelationships` y `otherRelationships` existan como relationship types activos y no sean placeholders.
- `sihsalus-content` solo define el consentimiento, el teléfono y el estado civil. Mientras no defina los demás
  person attributes del flujo PNS, el formulario no los pregunta. Definirlos es una decisión de privacidad.
- Los person attributes de `contactPersonAttributesUuid` deben venir de `sihsalus-content` y usar conceptos OCL codificados para estado VIH basal, contacto creado desde PNS, método PNS, convivencia, resultado IPV y consentimiento Ley 29733.
- Validar que `maritalStatusPersonAttributeTypeUuid` apunte al atributo codificado `Estado Civil`
  provisionado por `sihsalus-content`.
- Confirmar que `formsList.htsInitialTest` exista en content/QLTY antes de habilitar chequeos PNS/VIH como flujo obligatorio; `hivProgramUuid` y `encounterTypes.hivTestingServices` ya apuntan a metadata SIH Salus.

## TODO QA/QLTY

- Probar formulario por formulario en QLTY: abrir, completar campos obligatorios, guardar, recargar, editar si aplica y confirmar que relaciones/contactos leen los datos persistidos.
- Probar en QLTY el flujo end-to-end de relaciones familiares: buscar familiar existente, crear relación, recargar y confirmar persistencia.
- Probar creación de familiar nuevo desde el workspace como persona sin HCE, incluyendo parentesco,
  fecha de nacimiento exacta o estimada y datos mínimos.
- Simular un fallo al crear la relación después de crear la persona y comprobar que el reintento reutiliza
  el mismo UUID sin duplicarla.
- Probar edición y eliminación de relaciones, incluyendo confirmación visual y recarga de dashboard.
- Probar lista de contactos PNS/VIH: agregar contacto, editar atributos sensibles, validar consentimiento y confirmar lectura posterior.
- Comprobar en Historia familiar que la madre ve al hijo vinculado y el hijo ve a la madre,
  con su fecha de nacimiento y el enlace a la historia clínica correcta. Incluir personas
  sin HCE, fechas estimadas, ausentes o inválidas y navegadores con distintas zonas horarias.
- Validar permisos de usuario para crear/editar relaciones, person attributes y pacientes relacionados en QLTY.
- Mantener pacientes de prueba para hogar sin relaciones, hogar con familia nuclear, hogar extendido y contacto PNS sensible.

## TODO i18n/UI

- Agregar smoke tests que detecten claves crudas o textos técnicos visibles en relaciones, contactos y estados vacíos.
- Revisar componentes que usan `useTranslation()` sin namespace explícito cuando se renderizan desde slots del patient chart.
- Revisar textos de parentesco para evitar mezclar labels configurados en content con strings hardcodeados.
