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

El PDF generado se puede descargar con acceso de lectura. La tabla solo solicita
el cambio de estado cuando la sesión tiene los permisos de la aplicación
`app:home.fua` y `app:home.fua.editar`, además de `Read Fua` y `Update Fua`
del módulo FUA 1.0.99. El servidor valida cada operación.

### Vista del FUA del paciente

El visor busca la solicitud en la lista del paciente de la ficha abierta. Abre el
documento con la sesión de OpenMRS y la consulta de esa solicitud. Si falta la
consulta, hay dos solicitudes de la misma consulta o la selección corresponde
a otro paciente, el visor indica que no puede identificar el FUA. Al cambiar de
ficha se descarta la respuesta anterior.

La vista conserva los estilos de página de ambas caras. Se mantiene la
presentación estática sin scripts ni recursos externos. El acceso requiere
`app:home.fua` en la aplicación y `Read Fua` en el módulo. La vista no cambia
el estado de la solicitud. La descarga y la actualización de estado siguen
siendo acciones independientes. La página independiente admite una plantilla
HTML. Si el servicio solo indica que está funcionando, permite volver a la
gestión de FUA.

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

Este microfrontend espera que el backend (OMOD FUA) exponga endpoints compatibles, por ejemplo:

- `GET /ws/module/fua/solicitudes` — listado/paginado y filtrado por estado/fechas.
- `PUT /ws/module/fua/estado/update/{fuaId}` — actualización de estado.
- `GET /ws/module/fua/patient/{patientUuid}` — solicitudes del paciente, con sus identificadores de consulta.
- `POST /ws/module/fua/RenderFUA/{visitUuid}` — vista HTML de una solicitud existente.
- `GET /ws/module/fua/estado/list` — catálogo de estados disponibles.

Consulta la documentación del OMOD para detalles de parámetros y autenticación.

## Estado QLTY 2026-07-04

- QLTY tiene el OMOD FUA instalado y levantado como `fua` `1.0.80`.
- `GET /ws/module/fua/estado/list` y `GET /ws/module/fua/solicitudes` respondieron una excepcion de privilegios: `Read Fua Privilege` es requerido para lectura.
- La presencia del OMOD no alcanza para considerar listo el flujo FUA; falta seed/alineamiento de privilegios backend y guards frontend por rol.

## TODO backend/integración

- Mantener validacion de version/estado del OMOD FUA antes de habilitar la app en el import map.
- Seedear y probar privilegios de lectura/escritura FUA, empezando por `Read Fua Privilege`, contra usuarios reales de QLTY.
- Probar en QLTY la vista desde la ficha y la bandeja con el perfil Digitadores FUA y una consulta ficticia. Verificar ambas caras y el cambio de paciente.
- Definir comportamiento cuando el OMOD no esté disponible: ocultar link, mostrar error de integración o usar feature flag.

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
