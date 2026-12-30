# esm-odontologia-app

Este microfrontend vive en la carpeta `packages/apps/esm-odontologia-app` y se publica como `@sihsalus/esm-odontologia-app`.

App para el registro y consulta odontológica.

Terminología de dominio: visita = consulta, encounter = atención, appointment = cita.

## Marco normativo

- Ley N.° 26842, Ley General de Salud (Perú).

## Límites funcionales

- Permite visualizar, editar y guardar el estado odontológico durante la consulta.
- Organiza el workspace dental y la persistencia de la información odontogramática.
- No gestiona atención médica general ni otros módulos clínicos no dentales.
- No reemplaza el registro administrativo o de facturación.

## Integraciones

- Recursos y store del odontograma.
- UI especializada para la vista dental.
- Rutas y configuración del módulo odontológico.

La página `/odontologia` se abre fuera de la hoja clínica y por eso no tiene paciente.
Solo muestra un aviso (`EmptyState`) y el buscador compartido
(`patient-search-bar-slot`); al elegir a un paciente abre su hoja clínica en Atención
odontológica. No dibuja un odontograma, no pide datos clínicos ni ofrece guardar.

El odontograma completo también se muestra en CRED → Cuidado del niño sano →
Servicios adicionales mediante la extensión `cred-odontogram-dashboard`.
Reutiliza `odontologiaDashboard`, el mismo paciente, historial, editor, workspace
y persistencia del módulo odontológico. Conserva el privilegio de consulta
`app:hoja.clinica.odontologia` y el de edición; no concede permisos por acceder a
CRED. Es una extensión en línea y no sustituye el formulario CRED-016 de inspección
de cavidad bucal. La dentición sigue siendo una elección explícita del profesional.
El estado vacío reutiliza `EmptyState` de patient-common-lib, con su ilustración
y acción de registro estándar. En modo de solo lectura oculta esa acción.
La carga del historial usa `DataTableSkeleton` de Carbon con nombre accesible;
no muestra el editor ni ofrece registrar mientras la lectura está pendiente.

Al abrir la ficha se muestra el último evolutivo del inicial vigente. Si no hay
evolutivos, se muestra el inicial. El orden en que llegan las respuestas del
servidor no cambia esa selección. Si el profesional elige otro registro, la
actualización del historial respeta su elección.

Un error al leer el historial muestra el estado de error compartido, sin ofrecer
un odontograma inicial como si la lectura hubiera devuelto cero registros. Si la
lectura se recupera, conserva el borrador en curso. La aceptación de la integración
con backend/content y rol clínico se sigue en
[el issue #120](https://github.com/sihsalus/sihsalus-frontend.tasktree/issues/120).

## Dentición y persistencia

El odontograma inicial permite elegir dentición permanente (32 piezas) o temporal
(20 piezas) antes de ingresar datos clínicos. La selección es explícita; no se
infiere de la edad. Los registros guardados y los evolutivos conservan su variante.
Un nuevo evolutivo hereda la dentición de su inicial y comienza sin hallazgos.
El selector se bloquea al ingresar hallazgos, anotaciones o texto para evitar
que un cambio descarte información. Para otro tipo de dentición se registra un
nuevo inicial; esta integración no representa dentición mixta.

`OdontogramData.dentition` (`adult` o `child`) se guarda junto con los hallazgos,
los espacios, las especificaciones y las observaciones en el mismo snapshot JSON
del contrato AMPATH existente. Los snapshots históricos sin este campo se leen
como permanentes, que era la única variante disponible en el editor integrado.
No se añade un concepto, migración, OMOD ni almacén de estado. Las actualizaciones
siguen reutilizando los UUID de observaciones existentes. La consulta histórica
en pantalla completa no modifica el borrador compartido entre editores.

Dependencias: endpoints REST de encounters/obs de OpenMRS y los formularios,
conceptos y tipos de encuentro configurados en `config-schema.ts`. Se mantienen
los controles de acceso existentes; el dashboard requiere
`app:hoja.clinica.odontologia.editar` para iniciar edición. Los errores de guardado
conservan el borrador y usan la notificación segura existente. La ventana de
pantalla completa se abre con `app:hoja.clinica.odontologia`, para que quien solo
lee pueda ver un registro en grande; sin el permiso de edición no ofrece guardar.

La creación de iniciales y evolutivos requiere una consulta activa del mismo
paciente, el profesional y la ubicación de la sesión y el rol clínico configurado
en EmrApi. Reutiliza `useVisit`, `useSession` y `useEmrConfiguration`; no infiere
el profesional ni añade un UUID de rol alternativo. Si el contexto está pendiente,
falla o está incompleto, no envía el encuentro y conserva el borrador con una ayuda
traducida. El payload nuevo vincula explícitamente visita, ubicación y profesional.

El tablero se monta de nuevo para cada paciente: un registro abierto y sin guardar no
pasa al siguiente, aunque la hoja clínica cambie de paciente sin recargar la vista.

La edición verifica por GET el paciente y UUID del encuentro antes de reutilizar
sus UUID de observaciones. Envía únicamente las observaciones: conserva la visita,
fecha, formulario, tipo, ubicación y profesionales originales, incluso sin consulta
activa actual. No reasigna un registro histórico a la sesión vigente. La prueba
local cubre estos contratos; guardar/recargar/editar en QLTY sigue pendiente de la
aceptación coordinada indicada abajo.

### Procedencia y validación pendiente

La estructura temporal procede de la
[entrega de Mauricio Arenales](https://github.com/MauArenales/react-odontogram-v2/tree/bc00f0fa6d6120fdc3d493737ff57fbd1f7dd9ab)
(`childOdontogramData.json`, rama `mauricio`). Se adapta al renderer y catálogo
compartidos; no se incorporan los stores ni los componentes infantiles duplicados.
Las siluetas de raíces temporales se contrastaron con el anexo, página 22, de la
[NTS 188-MINSA/DGIESP-2022](https://cdn.www.gob.pe/uploads/document/file/3456674/NTS%20N%C2%BA%20188-MINSA/DGIESP-2022.pdf).

Las coronas 54/64 usan siete zonas (cuatro periféricas y tres centrales), y 85/75
usan diez (cuatro periféricas y seis centrales). El catálogo ofrece los diseños
compatibles de caries, alteraciones del esmalte, restauraciones, pulpotomía,
fractura, sellantes y desgaste para estas geometrías. El selector, el lienzo y el
detalle resuelven los dibujos desde el mismo registro de componentes. Las seis
superficies centrales nuevas comparten sus polígonos entre el diente, los rellenos
y los contornos; se agregan los números de diseño 15–20 sin renumerar los anteriores.
Los sellantes incorporan los diseños 3/4 para los surcos de las nuevas coronas.
Los números y dibujos de los registros permanentes existentes se conservan.

**Pendiente antes de habilitar para uso clínico:** aceptación de Mauricio/Odontología
y prueba coordinada de guardado y recarga contra el backend/content desplegados.
Las pruebas técnicas y la comparación del dibujo con el anexo no certifican toda
la simbología ni la operación clínica. Seguimiento:
[backlog #63](https://github.com/sihsalus/sihsalus-frontend.tasktree/issues/63).

QA mínimo: permanente/temporal, crear inicial, guardar/recargar/editar, evolutivo
con su inicial, consulta histórica durante un borrador, pantalla completa, bloqueo
del cambio con datos clínicos y permiso de solo lectura. Ejecutar pruebas con
cuentas y pacientes sintéticos en DEV/QLTY coordinado y obtener aceptación de
Odontología. Las pruebas locales no acreditan ese entorno ni la conformidad clínica.

Despliegue y reversión: el lector nuevo comprende snapshots adultos anteriores,
pero un frontend anterior al cambio solo dibuja piezas permanentes. Después de
crear snapshots temporales, no volver a ese lector para uso odontológico; mantener
la lectura compatible o suspender coordinadamente ese flujo mientras se corrige.
Conservar los encounters y observaciones existentes.

## Interfaz y accesibilidad

- Los controles, ayudas, estados vacíos y nombres accesibles usan los catálogos
  de interfaz `en.json` y `es.json`. Los nombres de hallazgos, subtipos y la
  documentación clínica provienen del catálogo odontológico existente en español;
  traducir la interfaz no modifica sus identificadores, colores ni datos guardados.
- El selector de diseños conserva Carbon Modal, sus botones nativos y el estado
  `aria-pressed`. Enter y Espacio activan la misma acción que el ratón. El modo de
  selección múltiple conserva el diálogo abierto.
- El diálogo usa `enableFocusWrapWithoutSentinels` de Carbon para retener el foco
  al recorrer los diseños y `launcherButtonRef` para devolverlo a la pieza al cerrar.
- Cada pieza mantiene su dibujo de 60 × 120 unidades dentro de un botón nativo
  con nombre accesible, foco visible y activación por teclado. El modo de lectura
  deshabilita estos botones; la aplicación de diseños conserva el contrato clínico.
- Limpiar un hallazgo usa un botón Carbon independiente del selector y devuelve
  el foco a este. Solo limpia la selección temporal; no elimina hallazgos guardados
  ni guarda una atención.
- Los diálogos y la búsqueda tienen etiquetas de cierre y limpieza en el idioma
  activo. Un diseño no disponible muestra un mensaje comprensible sin nombres de
  componentes internos.
- Las pruebas de componentes usan ambos catálogos con i18next y comprueban
  selección por teclado, limpieza, etiquetas y consulta de notas en modo lectura.
  El flujo completo de registro, guardado, recarga y edición histórica requiere
  aceptación coordinada en QLTY con datos sintéticos. La revisión integral del
  lienzo, denticiones y contenido clínico continúa en
  [el issue #122](https://github.com/sihsalus/sihsalus-frontend.tasktree/issues/122)
  y los issues de aceptación odontológica; estas pruebas no certifican su cierre.
