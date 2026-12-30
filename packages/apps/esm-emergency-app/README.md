# esm-emergency-app

App para flujos de urgencias y triage.

Terminología de dominio: visita = consulta, encounter = atención, appointment = cita.

## Marco normativo

- Ley N.° 26842, Ley General de Salud (Perú).
- NTS 042-MINSA/DGSP-V.01, Norma Técnica de Salud de los Servicios de Emergencia (RM 386-2006/MINSA), con las
  definiciones y los anexos 1, 4 y 7 que reemplazó la RM 625-2026/MINSA en julio de 2026: prioridades I a V,
  tiempos de espera y permanencia. Las reglas están en
  [`src/emergency-workflow/README.md`](src/emergency-workflow/README.md).
- NTS 139-MINSA/2018/DGAIN, Gestión de la Historia Clínica (RM 214-2018/MINSA): contenido mínimo de la
  historia breve de emergencia (Anexo 7) y del libro de emergencias.

## Límites funcionales

- Administra la experiencia operativa del servicio de emergencia.
- Incluye triage, paneles de urgencias, flujos de atención y vistas de seguimiento clínico.
- Registra a dónde va el paciente al salir de emergencia, pero no gestiona camas de hospitalización ni el
  ciclo completo de admisión/egreso.
- No sustituye módulos especializados como laboratorio, farmacia o facturación.
- Permite iniciar atención de pacientes no identificados o incapaces de comunicarse sin bloquear por falta de DNI.

## Identidad en emergencia

El flujo de emergencia puede registrar o seleccionar un paciente y luego crear visita/cola. Para pacientes no identificados o incapaces, debe capturar:

- condición de comunicación,
- estado de identificación,
- responsable, institución o autoridad,
- vínculo o tipo de responsable cuando se conoce,
- servicio/ubicación y contexto operativo de ingreso.

Al registrar:

- La condición de comunicación, el estado de identificación y el tipo de responsable se guardan
  con los conceptos de `sihsalus-content` (`src/emergency-workflow/emergency-intake-concepts.ts`).
  Las alertas del paciente y la tabla de emergencia los leen de ahí.
- El responsable se guarda como `Person` vinculada con `Relationship` (madre, padre, apoderado o
  acompañante), igual que en Admisión. Requiere `Add People` y `Add Relationships`. Sin esos
  permisos, o si el servidor falla, el registro continúa y el dato pasa a las observaciones de la
  visita.
- Si el paciente llegó solo, se elige `Llegó sin acompañante` y no se pide un nombre.
- De un paciente no identificado no se guarda dirección, documento ni seguro.

La tabla de emergencia debe permitir ubicar al paciente por HCE/código temporal, responsable, estado de identificación, condición de comunicación, servicio, ubicación y estado de cola. No debe depender del DNI como identificador principal.

## Lista de pacientes

La página muestra a todos los pacientes que están en la UPSS de emergencia, en cualquiera de sus colas,
incluida la general que ofrece Colas de servicio. Lee todas las páginas que entrega el servidor. No
sigue los filtros elegidos en Colas de servicio; solo los siguen las mismas piezas cuando se muestran
dentro de esa página.

- **Etapas.** Triaje reúne a quien aún no tiene prioridad de I a V y Atención a quien ya está en su
  cola. `src/utils/stage.ts` decide la etapa por la cola y su estado.
- **Orden.** Primero lo más urgente y, con la misma prioridad, quien llegó antes. Antes del triaje, quien
  ingresó como Emergencia cuenta como Prioridad I y los demás como Prioridad II. A los demás se los muestra
  con la prioridad `Por asignar`, aunque otra cola les haya puesto una etiqueta como `No Urgente`.
- **Tiempos.** Se cuentan desde la llegada, no desde el último cambio de cola. El resumen, el aviso y la
  tabla señalan a quien pasó el límite de su prioridad.
- **Errores.** Si la lista no se puede leer, se muestra el error y no una lista vacía. Si falla una
  actualización posterior, quedan los últimos datos con un aviso de que pueden estar desactualizados.

La página `/emergency` incluye su propio `WorkspaceContainer`, que solo necesita el registro rápido (panel
lateral v1). En `/home/emergency` ese registro se abre en el de la página de inicio: montar otro lo dibuja
dos veces. El triaje y la atención son paneles v2 y no dependen de él.

## Búsqueda y filtros de la lista

La búsqueda y los filtros se aplican juntos. La búsqueda mira solo textos que se leen en la tabla: nombre,
HC, documento, problema de comunicación, motivo de consulta, responsable y personal de salud. Ignora
tildes, mayúsculas y el orden de las palabras. Lo demás tiene su propio filtro. `Limpiar filtros` borra
el texto y las selecciones, y solo aparece cuando hay algo que limpiar. Si una actualización deja sin
coincidencias un filtro activo, su selección permanece visible.

Cambiar la búsqueda, un filtro, la etapa o el tamaño de página vuelve a la primera página. La
actualización de datos conserva la página actual mientras siga existiendo; si desaparece, muestra la
última disponible. Estos controles no modifican la prioridad ni las entradas. `Retirar de la cola a
estos pacientes` actúa sobre los que coinciden con la búsqueda y los filtros, después de confirmar.

`Imprimir etiqueta` abre el diálogo compartido de `esm-patient-label-printing-app`. Solo aparece con el
permiso que exige el servidor, `App: Can generate a Patient Identity Sticker`.

La primera columna reúne nombre, edad, sexo, HC y documento, y avisa si falta identificar al paciente o si
no puede comunicarse. En pantallas estrechas, la tabla permite desplazamiento horizontal por teclado sin
ocultar columnas clínicas; desde tableta, el botón del siguiente paso queda fijo a la derecha. El registro
rápido adapta sus campos al ancho del panel lateral; las acciones para registrar pacientes identificados o
sin identificación usan los botones estándar de Carbon.

Las regresiones locales están en
`src/emergency-dashboard/emergency-queue-table/emergency-queue-table.component.test.tsx`
y `src/resources/emergency-queue-loading.test.tsx`.
La aceptación del flujo requiere un smoke con datos sintéticos en DEV/QLTY:
combinar filtros, limpiar selecciones y comprobar la lista mientras cambia
la cola. Las pruebas locales no sustituyen esa validación del backend desplegado.

## Integraciones

- APIs y recursos de urgencias, triage y contexto clínico.
- Componentes de panel, home de emergencia y flujos modales.
- Dependencias compartidas para estado, navegación y errores.
- Registro de pacientes, Patient Search y Libro de Atenciones para continuidad administrativa.

El tipo predeterminado de las nuevas clasificaciones es **Triaje de Emergencia**
(`978deb64-358e-4c78-bbb0-04cea73df805`), provisionado por content. Los dos
launchers conservan el perfil `emergency-triage` y la UPSS de emergencia; el
workspace compartido de vitales atribuye al proveedor de sesión con el rol
`bd16c32b-6784-45e6-9504-df1cfe0b62e5`. Ambos launchers transmiten
`emergencyVisitTypeUuid` como `expectedVisitTypeUuid` y `emergencyLocationUuid`;
el formulario impide guardar o encolar si la visita activa no tiene ese tipo y
esa UPSS, o si falta dicho contexto. Una configuración explícita puede elegir
otro tipo. El triaje ambulatorio conserva su contrato separado. No se reclasifican
encuentros históricos mixtos como triajes de emergencia por su UUID ni se
reescriben durante una lectura.

## Atención y salida

`Registrar atención` abre la primera nota. Desde entonces la misma acción se llama `Evolución o salida` y
cada vez agrega otra nota. Las notas guardadas no se modifican y se leen dentro del mismo formulario. El
paciente sigue en la lista hasta que se registra su salida.

- **Qué se pide.** La primera nota pide lo que la NTS 139 exige en la historia breve de emergencia y la de
  evolución, al menos un dato. `src/attention/useNoteSections.ts` decide qué es obligatorio.
- **Dónde se guarda.** Cada nota es un encuentro `Atención en Emergencia` a nombre del profesional de la
  sesión, con una observación por texto. Los conceptos son los de `sihsalus-content` y se configuran en
  `attentionEncounter`. Un usuario sin profesional vinculado no puede guardar.
- **Diagnósticos.** Se eligen del catálogo CIE-10 con su tipo; el primero es el principal. Codificarlos
  requiere `Edit Diagnoses`; quien no tiene ese permiso los escribe como texto. La evolución parte de los
  últimos diagnósticos y solo los guarda otra vez si cambiaron: los finales son los de la última nota que
  los tenga.
- **Salida.** Pide el destino y, en el alta médica, también la condición y las indicaciones. El destino se
  guarda con un texto fijo en español (`destinationTexts`) porque content no tiene respuestas codificadas.
  Después el paciente sale de las colas de la UPSS y se cierra su visita, salvo que sea de otro servicio,
  como una hospitalización, o que `closeVisitOnDisposition` esté desactivado.
- **Fallas.** Si se pierde la respuesta del servidor, el formulario busca la nota por su UUID antes de decir
  que no se guardó, y reintentar no la duplica. Si la nota se guardó y falló la salida, el reintento repite
  solo la salida.

Cada paciente tiene su propio formulario: abrir el de otro pregunta antes de descartar lo escrito y nunca
pasa el texto de uno a otro. Los signos vitales se registran en el formulario compartido. La hoja de
referencia, el ingreso a hospitalización y el fallecimiento se completan en sus módulos.

## Recuperación al abrir una atención

El inicio desde la cola confirma primero el estado en el servidor y espera el
resultado del formulario de triaje o de atención. Si su apertura falla o se
cancela, el modal conserva el estado confirmado y ofrece reintentar solamente
la apertura. No revierte la cola ni vuelve a enviar una actualización ya
confirmada. Las peticiones repetidas mientras se abre el formulario se ignoran.

Un error al actualizar la vista de la cola se comunica por separado y no se
interpreta como fallo del cambio guardado.
La aceptación en DEV/QLTY debe comprobar apertura cancelada, apertura fallida,
reintento y el estado final de una entrada sintética.
