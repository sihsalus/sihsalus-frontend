# esm-staff-scheduling-app

Microfrontend O3 para Programación de Turnos/Recursos.

## Alcance

- Registra turnos de personal de salud por fecha, ambiente, servicio y horario: el mismo turno en varios días de una sola vez, y también los que terminan al día siguiente.
- Muestra el rol del mes con una fila por profesional y una columna por día, sus turnos y sus horas, y lo imprime.
- Registra disponibilidad de ambientes de atención, y avisa si un turno queda fuera de ella.
- Genera cupos derivados por duración y capacidad.
- Permite publicar o suspender turnos para controlar los cupos ofertables. **Citas todavía no usa esos cupos.**

La UI consume datos reales de OpenMRS para proveedores, ubicaciones y servicios de cita.

## Reglas de la norma

Los tipos de turno y los límites son los de la Directiva Administrativa 355-MINSA/DGAIN-2024 (RM 242-2024/MINSA).

| Regla | Numeral | Qué hace la página |
| --- | --- | --- |
| Tipos de turno | 5.2.38 | Los ofrece, y propone sus horas. La directiva fija cuánto duran, no a qué hora empiezan: son editables. |
| Jornada de 150 horas al mes | 5.25 | Avisa. No cuenta el retén, porque la directiva no lo incluye y no es presencia en el hospital (5.2.12). |
| No más de 12 horas seguidas | 5.9 | Avisa, también entre un mes y el siguiente. |
| Consulta externa de 4 horas | 5.8 | Avisa en los turnos que ofrecen cupos. |
| Guardia y retén a la misma hora | 6.2 | No lo permite, como tampoco dos turnos cualesquiera a la misma hora. |
| Publicación antes de que empiece el mes | 5.35 | Avisa si el mes ya empezó y quedan borradores. La hoja impresa es para un lugar visible: solo lleva lo publicado y no lleva documentos de identidad. |

Los avisos no impiden guardar ni publicar, porque la directiva admite excepciones con su informe.

## Persistencia

Mientras no exista un `.omod` dedicado de RRHH/turnos, la planificación se guarda como JSON versionado en ajustes del sistema de OpenMRS:

- `sihsalus.staffScheduling.<AAAA-MM>.<uuid del profesional>`: los turnos de una persona en un mes.
- `sihsalus.staffScheduling.rooms`: los horarios de los ambientes.
- `sihsalus.staffScheduling.roster`: donde antes estaba todo junto. Solo se lee, y cuenta para quien aún no tiene su propio ajuste. No se borra.

Un ajuste admite 64 KB, que los turnos de un hospital llenan en pocas semanas; por eso hay uno por persona y mes. Cada cambio vuelve a leer el ajuste antes de escribirlo, para no perder lo que otra persona guardó. Un ajuste que no se puede leer se avisa con su nombre y nunca se sobrescribe.

## Permisos

- `app:programacionTurnosRecursos`: abrir la página.
- `Get Global Properties`: leer los turnos.
- `Manage Global Properties`: programar, publicar y cambiar ambientes. Sin él, la página es solo de consulta. Permite cambiar **cualquier** ajuste del sistema, así que no conviene darlo a cada jefatura: es una razón más para el `.omod`.

## Brecha backend

Para producción de alto volumen o interoperabilidad fuerte, este módulo debería migrar su persistencia a un `.omod` dedicado con entidades de turnos, auditoría, privilegios y endpoints REST. Mientras tanto, dos personas que guardan a la vez turnos **del mismo profesional y mes** todavía pueden perder uno de los dos cambios, y no queda registro de quién cambió cada turno.
