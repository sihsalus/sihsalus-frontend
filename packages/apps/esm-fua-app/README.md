![Node.js CI](https://github.com/PROYECTO-SANTACLOTILDE/sihsalus-esm-modules/workflows/Node.js%20CI/badge.svg)

# @pucp-gidis-hiisc/esm-fua-app — Formato Único de Atenciones (FUA)

Microfrontend para OpenMRS 3.x que implementa la UI del Formato Único de Atenciones (FUA) para el contexto peruano. Permite listar, filtrar y visualizar solicitudes FUA, así como abrir el visor HTML del documento generado por el backend.

## Características

- Dashboard FUA con tiles por estado (solicitados, en progreso, completados, rechazados).
- Tabs/tablas con filtros de fecha y estado de solicitud FUA.
- Visor HTML del FUA (integrado con el microservicio generador).
- Link de acceso desde el panel izquierdo de OpenMRS 3.

En **FUAs solicitados**, un fallo de carga permite reintentar. Si falla una
actualización, la tabla indica que está mostrando los últimos datos disponibles.
La tabla acepta la lista de solicitudes directamente o dentro de `results`.
Cada fila debe incluir el ID numérico de su solicitud. Ante una respuesta
mal formada se muestra el aviso de carga correspondiente. Las fechas ausentes
o ilegibles se muestran como `N/A`.

**Descargar FUA** comprueba la cabecera `%PDF-` y el marcador final `%%EOF` antes de
iniciar la descarga y solicitar el cambio de estado. Detecta respuestas vacías,
HTML y cortes sin marcador final. No comprueba el contenido de cada página ni
si el navegador terminó de guardar el archivo.

### Selección y descarga

Desde la ficha o la bandeja se solicita el documento de la fila elegida.
La ficha comprueba que pertenezca al paciente actual y descarta la respuesta
anterior al cambiar de paciente. El servidor revisa la consulta completa,
incluidas las filas ocultas por filtros, antes y después de pedir el documento.
Solo abre la selección vigente y única. Puede coexistir una solicitud cancelada
con un documento diferente. Una entrada por consulta sin selección explícita
no resuelve varias filas.

Si cambian la versión, el estado o el documento, falta una solicitud vigente o
hay más de una, actualice la lista. Si el conflicto continúa, consulte a
Seguros. El visor mantiene las dos caras y los estilos de la plantilla sin
ejecutar scripts ni cargar recursos externos. La vista requiere `app:home.fua`
y `Read Fua`. Abrir la vista conserva el estado.

Al iniciar la descarga validada de un FUA `PENDIENTE`, la bandeja solicita
la emisión si la sesión también tiene `app:home.fua.editar` y `Update Fua`.
El módulo confirma la misma selección y resuelve un único estado activo
`EMITIDO` o `DESCARGADO` por nombre. Las reimpresiones conservan el estado.
Si la confirmación falla, revise el estado antes de repetir. La emisión interna
no acredita la recepción en SETI-SIS. Las acciones manuales consultan el
catálogo de la instalación y no suponen identificadores numéricos fijos.

### Enviados a SETI-SIS

El indicador y la pestaña usan la misma lista que Solicitudes FUA para contar
todas las filas activas con estado «Enviado a SETI-SIS». El catálogo debe
identificar ese estado de forma inequívoca para mostrar una cifra. Si falta o
no se puede verificar, el indicador muestra una raya. EMITIDO se mantiene
separado. La consulta conserva el historial y no transmite documentos.

### Integridad de la acreditación SIS

Una acreditación se considera completa únicamente cuando la visita conserva el
número de afiliación, el estado SIS y la fecha/hora de consulta
`e3a66f60-4abe-4948-b323-7c4935d8eb8a`. Un estado `Vigente` sin número o fecha no entra en la generación masiva y requiere la
misma confirmación explícita de contingencia que cualquier acreditación no
vigente o incompleta en la generación individual.

Los UUID de los cuatro atributos de cobertura de la visita son parte del
contrato canónico de `esm-patient-common-lib`, el mismo que consumen Hoja
Clínica y Visitas Activas. No se configuran por separado en FUA: un override
aislado haría que la lista leyera atributos diferentes de los que se escriben
al iniciar o sincronizar una consulta.

## Instalación

Instalar desde npm (tag `next`):

```bash
npm install @pucp-gidis-hiisc/esm-fua-app@next
# o
yarn add @pucp-gidis-hiisc/esm-fua-app@next
```

Agregar a tu import map (OpenMRS 3 SPA):

```json
{
  "imports": {
    "@pucp-gidis-hiisc/esm-fua-app": "https://unpkg.com/@pucp-gidis-hiisc/esm-fua-app@next/dist/pucp-gidis-hiisc-esm-fua-app.js"
  }
}
```

Con eso, el módulo registra sus rutas y extensiones automáticamente.

## Rutas y Extensiones

- Rutas registradas:
  - `#/fua-request` (dashboard principal FUA)
  - `#/fua-viewer` (visor de FUA)
- Extensiones principales (slots):
  - `homepage-dashboard-slot` → enlace “Formato Único de Atención”.
  - `fua-tiles-slot` → tiles de resumen por estado.
  - `fua-panels-slot` → paneles/tablas por estado.

## Configuración

Puedes sobreescribir la configuración vía SPA config de OpenMRS:

```json
{
  "@pucp-gidis-hiisc/esm-fua-app": {
    "enableFuaApprovalWorkflow": false,
    "fuaGeneratorEndpoint": "https://<tu-host>/services/fua-generator/demo"
  }
}
```

Campos soportados:

- `enableFuaApprovalWorkflow` (boolean): habilita el flujo de aprobación (WIP según backend).
- `fuaGeneratorEndpoint` (string): URL del microservicio que genera el HTML del FUA.

## Requisitos de Backend

El visor requiere el módulo FUA 1.1.2 con las siguientes rutas de OpenMRS.

- `GET /ws/module/fua/list` y `GET /ws/module/fua/solicitudes` para la bandeja.
- `GET /ws/module/fua/patient/{patientUuid}` para la ficha.
- `GET /ws/module/fua/estado/list/` para el catálogo de estados.
- `POST /ws/module/fua/solicitudes/vista` y `POST /ws/module/fua/solicitudes/pdf` para el documento.
- `PUT /ws/module/fua/solicitudes/emitir` para confirmar la descarga de una solicitud pendiente.
- `PUT /ws/module/fua/estado/update/{fuaId}` para las otras acciones manuales.

Las rutas de vista, PDF y emisión reciben los mismos datos de la fila en JSON
(`id`, `uuid`, `visitUuid`, `version`, `estadoId` y `fuaGeneratorUuid`).
HTTP 409 indica que no se pudo confirmar la selección o el estado. Se evita
el reintento automático con rutas que solo conocen la consulta.

Coordine la actualización con emisión en pausa. Instale primero el módulo,
después el visor. Antes de reabrir, compruebe con Digitadores FUA y datos
ficticios la ficha, la bandeja, el cambio de paciente, las dos caras del PDF,
la emisión y la reimpresión. Si falla, mantenga la pausa y recupere el par
anterior empezando por el visor. Con el módulo 1.1.1 no se puede confirmar
la fila seleccionada en consultas que tienen historial.

## Desarrollo local

Desde el monorepo:

```bash
# levantar en modo desarrollo (desde la raíz)
yarn start

# build de este paquete
yarn workspace @pucp-gidis-hiisc/esm-fua-app build
```

Estructura relevante:

- `src/` componentes, extensiones, rutas y workspaces.
- `src/routes.json` define rutas y extensiones.
- `src/config-schema.ts` define la configuración soportada.

Para comprobar que el navegador conserva las reglas de impresión de la cabecera,
ejecutar también la prueba del visor con jsdom desde la raíz del repositorio.

```bash
yarn workspace @sihsalus/esm-fua-app test src/utils/safe-fua-html.test.ts --environment jsdom
```

## Compatibilidad

Peer deps clave:

- `@openmrs/esm-framework` 8.x
- `react` 18.x
- `react-router-dom` 6.x

## Licencia

MPL-2.0
