# esm-home-app

App de inicio y punto de entrada del portal.

Terminología de dominio: visita = consulta, encounter = atención, appointment = cita.

## Marco normativo

- Ley N.° 29733, Ley de Protección de Datos Personales (Perú).

## Límites funcionales

- Presenta la página principal y el redireccionamiento inicial del usuario.
- Organiza accesos rápidos, navegación lateral y contenidos de bienvenida.
- Las ilustraciones SVG de accesos rápidos se importan con `?url` para conservar
  su uso como `src` de imagen con el Rspack compartido de OpenMRS 10.
- No gestiona procesos clínicos ni operativos especializados.
- No reemplaza los módulos funcionales del dominio; solo actúa como landing del producto.
- No debe implementar lógica de negocio de búsqueda, admisión, colas, citas ni historia clínica; debe delegar a los módulos dueños del flujo.

## Integraciones

- Rutas raíz, redirecciones y menú lateral.
- Configuración compartida del shell y módulos visibles por rol.
- Componentes de dashboard y layout global.

## Contratos de navegación

- La redirección de `/home` al panel predeterminado reemplaza la entrada del historial. No crea una pantalla intermedia: al volver desde Inicio, el navegador debe regresar a la página anterior conservando sus parámetros. La selección por rol y el panel alternativo mantienen el mismo criterio.
- La regresión de historial cubre búsqueda → Inicio → Citas y el recorrido inverso con Atrás/Adelante, tanto para el panel general como para el asignado por rol. Cuando no hay paneles disponibles, se conserva la página de error y la posibilidad de volver.
- Los accesos rápidos deben lanzar rutas/workspaces registrados por otros módulos, no duplicar su comportamiento.
- **Pacientes recientes**, inmediatamente después de **Buscar paciente**, abre `/recent-patients` de `esm-patient-search-app`. Exige los permisos de búsqueda e historia clínica, y respeta `search.showRecentlySearchedPatients` del buscador. Si su configuración aún no está disponible, los demás accesos siguen visibles. La lista y sus reglas de sesión permanecen en el módulo de búsqueda; Inicio no lee ni almacena pacientes.
- El acceso a búsqueda de paciente debe comportarse igual que la lupa del top bar: abrir el panel y cerrar sin dejar la página en blanco.
- Los textos de navegación deben usar traducciones visibles para usuario final. Keys como `caseMonitoring` no deben aparecer en la UI.
- El menú lateral debe usar nombres operativos: por ejemplo `Colas de atención`, `Servicios de emergencia`, `Monitoreo y seguimiento de casos`.
- Los **enlaces de referencia** son la única sección de la home que sale de SIH Salus, y se mantienen visualmente separados de los accesos rápidos por eso mismo: borde punteado, ícono de apertura externa y una leyenda que lo dice. Son filas bajas con el ícono de cada sitio; en el teléfono quedan solo el ícono y el nombre. Van después de los números del día, que son del establecimiento. No deben migrarse a la grilla de tarjetas, porque un clínico tiene que poder distinguir de un vistazo un módulo del sistema de un sitio de terceros. Cada enlace abre en pestaña nueva con `rel="noopener noreferrer"` — `noreferrer` evita filtrar la URL de SIH Salus, que en algunas rutas lleva el UUID del paciente.
- La lista vive en la configuración (`clinicalReferenceLinks`), no en el código: se cura por sede desde Herramientas del Implementador sin recompilar. Cada enlace tiene nombre, una descripción de pocas palabras, dirección `https://` y, si se quiere, un ícono de la biblioteca compartida (`omrs-icon-…`). Una lista vacía oculta la sección, y la sección se oculta sola cuando el navegador está sin conexión.
- Antes de cambiar una dirección hay que abrirla y mirar dónde termina: gob.pe ubica una colección solo por su número, y la que figuraba para las normas del MINSA abría los comunicados de otra entidad. Se prefiere la versión oficial en español; si no existe, la descripción dice que el sitio está en inglés. Última revisión de los diez enlaces: 23 de diciembre de 2026.
- Los **números del día** usan `MetricTile` de `esm-patient-common-lib`. Mientras un número no se conoce, por carga o por error, se muestra `--` y nunca un cero.

## Riesgos conocidos

- Un acceso rápido mal cableado puede dejar rutas huérfanas o paneles abiertos sin dueño.
- Cambios en navegación pueden romper sidebars del patient chart si reutilizan slots o nombres de dashboard sin validar.
- Este módulo suele ocultar problemas de registro en otros microfrontends porque es el primer punto de entrada del usuario.

## Tipado y validación

El código y las pruebas usan las [opciones estrictas de TypeScript](tsconfig.json) declaradas en este paquete;
los archivos `*.test.tsx` también forman parte del chequeo.
Desde la raíz, ejecutar `yarn workspace @sihsalus/esm-home-app typescript`
y los scripts `lint`, `test` y `build` del mismo paquete.
