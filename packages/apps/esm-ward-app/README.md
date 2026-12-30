# esm-ward-app

App para la gestión operativa de sala/hospitalización.

Terminología de dominio: visita = consulta, encounter = atención, appointment = cita.

## Marco normativo

- Ley N.° 26842, Ley General de Salud (Perú).
- NTS N.° 139-MINSA/2018/DGAIN, gestión de la historia clínica: define el egreso y sus motivos (alta, retiro voluntario, fallecimiento, traslado a otra IPRESS o fuga), pide registrar servicio, cama y episodio, y obliga a entregar el informe de alta. Las pantallas usan sus palabras: ingreso, traslado y egreso.

## Límites funcionales

- Presenta la sala, camas, pacientes internados y acciones operativas del ward.
- Facilita la navegación por vista de sala, tarjetas de paciente y selección de ubicación.
- Usa el encabezado compartido de Citas (`PageHeader`) con el título Hospitalización y el selector de sala persistente. Antes de seleccionar una sala muestra una indicación; conserva el encabezado durante la carga y ante una ubicación inválida.
- La sala seleccionada se identifica en la URL. Cambiarla mantiene la ruta `/home/ward/:locationUuid`, sin anidar ubicaciones ni usar un iframe. El contenido utiliza el scroll de la página para ajustarse a la altura del encabezado.
- El catálogo del selector lee todas las páginas REST de ubicaciones con la etiqueta `Admission Location`. Distingue carga, catálogo vacío y error; permite reintentar sin cambiar la sala seleccionada y no presenta listas parciales.
- Las vistas y workspaces montados como parcels independientes resuelven la misma sala desde la ruta canónica, incluso fuera del Router de React. La sede de inicio de sesión no sustituye una selección de sala.
- Una ubicación inexistente o sin la etiqueta de admisión muestra un estado inválido. Los fallos de consulta permiten reintentar; una respuesta ausente, malformada o de otra sala no habilita el contenido clínico.
- El nombre de la sala, las métricas y las solicitudes de ingreso se distribuyen en varias filas cuando falta espacio. Un fallo al leer solicitudes se muestra aunque todavía no existan datos.
- Lo que no se pudo leer (pacientes ingresados, camas o solicitudes) se nombra en un aviso con un botón para reintentar. La última lectura completa sigue a la vista, y una cifra que no se conoce aparece como `–`, nunca como cero.
- Una cama vacía en limpieza, mantenimiento o aislamiento lo indica en su tarjeta y en el selector de cama, y no cuenta como libre. No impide asignarla. El estado se cambia en Administración de camas.
- No gestiona urgencias, consulta externa ni facturación.
- No sustituye el módulo de admisión completa ni el alta hospitalaria global.

## Movimientos del paciente

La sala muestra primero a quien está ingresado sin cama y después cada cama en su orden. El nombre de la persona abre su panel, con un menú para lo que se puede registrar.

- **Ingreso.** Desde una solicitud, desde la búsqueda de pacientes o desde la tarjeta de quien ocupa una cama sin figurar como ingresado. La cama es opcional. Hace falta una consulta activa; si no la hay, se inicia desde el mismo panel, ya con el tipo de consulta de hospitalización (`hospitalizationVisitTypeUuid`) y en el servicio al que pertenece la sala, que es su ubicación superior. Quien ya está ingresado en otra sala queda registrado como traslado y no como un segundo ingreso.
- **Traslado.** Se pide a otra sala con una nota. La persona sigue en la suya, con su cama, hasta que la otra la recibe. Una solicitud nueva reemplaza a la pendiente.
- **Cambio de cama.** Dentro de la misma sala, o quedar sin cama.
- **Solicitud anulada.** Pide el motivo.
- **Egreso.** Pide el motivo entre los destinos de tipo `DISCHARGE` del servidor y libera la cama. La consulta sigue abierta para completar el informe de alta. El fallecimiento se registra además en la historia clínica.
- **Notas de hospitalización.** Se escriben, corrigen y eliminan; quedan a la vista su autor y sus versiones anteriores. Se guardan en la sala donde está la persona.

Si después de guardar falla un paso menor, como liberar la cama, el panel se cierra y un aviso dice qué falta: lo guardado no se vuelve a pedir. Si no se guardó nada, el formulario sigue abierto con lo escrito. Cambiar de sala cierra los paneles de la anterior.

Los formularios clínicos, las órdenes y los signos vitales son de otras apps. Toman al paciente de las propiedades del grupo de paneles y del almacén compartido de la historia clínica; `useSharedPatient` lo pone ahí mientras el panel de la persona está abierto y lo retira al cerrarlo.

La consulta de un menor pide a su acompañante. Los paneles que lo buscan y lo registran son de `esm-patient-chart-app` y están declarados en la misma ventana que la consulta, porque un panel solo puede abrir otro de su ventana.

## Lo que necesita del servidor

- Los tipos de encuentro que publica `/ws/rest/v1/emrapi/configuration`: ingreso, traslado, egreso, nota, solicitud de traslado, asignación de cama y anulación. Ninguno de los tres primeros debe servir para otra cosa: EMRAPI cuenta como ingreso cualquier encuentro del tipo de ingreso, también el de un formulario.
- Los destinos (`dispositions`) y sus conceptos. Sin ellos EMRAPI no puede leer las solicitudes ni la lista de ingresados, y responde 200 con el error en vez de la lista. Aquí una respuesta sin su lista cuenta como fallo de lectura.
- Si falta algo para guardar, el formulario lo dice antes de llenarlo. El ingreso y la cama solo necesitan los tipos de encuentro.
- `app:home.hospitalizacion` permite ver; `app:home.hospitalizacion.editar`, registrar. El servidor pide además `Get Admission Locations`, `Get Beds` y `View Metadata Via Mapping` para leer la sala, y `Assign Beds` con `Edit Admission Locations` para dar o liberar una cama. Sin `View Metadata Via Mapping`, EMRAPI no reconoce los tipos de encuentro y ninguna lista se puede leer. Quien registra debe figurar como personal de salud.

## Integraciones

- APIs de ward, camas, ubicaciones y pacientes internados.
- El catálogo usa `/ws/rest/v1/location` con filtro `tag=Admission Location` y representación `uuid,display,name`; la validación de la sala conserva la consulta individual con sus etiquetas y su servicio. Reutiliza SWR y la paginación compartida del framework.
- Componentes de vista de sala, header y selector de ubicación.
- Rutas y recursos propios del contexto de hospitalización.

## Validación de presentación

- `yarn workspace @sihsalus/esm-ward-app test`: estados del selector, paginación y reintentos, errores de solicitudes, ubicación inválida o discordante, navegación dentro y fuera del Router; ingreso, traslado, cambio de cama, anulación, egreso y notas desde la página de la sala, con lo que se envía y lo que la sala muestra después.
- `test-utils/hospital.ts` es un hospital sintético que responde como EMRAPI, el módulo de camas y la API REST, también cuando fallan. `test-utils/render-ward.tsx` abre los paneles por su nombre, con las reglas del contenedor real.
- Verificar en escritorio y móvil que el selector sea accesible, que los nombres largos y las métricas no oculten acciones y que las camas sigan visibles al desplazarse.
- En DEV/QLTY con datos sintéticos, verificar cambio de sala, atrás/adelante, vistas predeterminada y materna, solicitudes y sus workspaces. Las pruebas locales con respuestas simuladas no sustituyen esta comprobación del SPA desplegado y su contenido.
