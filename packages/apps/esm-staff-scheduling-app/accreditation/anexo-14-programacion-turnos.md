# Evidencia funcional: Anexo 14 Programación de Turnos/Recursos

El microfrontend `@sihsalus/esm-staff-scheduling-app` cubre el flujo operativo base solicitado por el Anexo 14.

| Criterio | Cobertura |
| --- | --- |
| `N1.PRG.01.01` | Usa ubicaciones OpenMRS como ambientes donde se realizan atenciones. |
| `N1.PRG.01.02` | Registra días, horarios y fechas de vigencia de la disponibilidad de cada ambiente, y avisa si un turno queda fuera de ella. |
| `N1.PRG.02.01` | Registra programación de personal de salud, ambiente, servicio, fecha y horario, en varios días a la vez. |
| `N1.PRG.02.02` | Gestiona turnos de atención del personal de salud con estado borrador/publicado/suspendido, con los tipos de turno y los límites de la Directiva Administrativa 355-MINSA/DGAIN-2024. |
| `N1.PRG.02.03` | Muestra el rol del mes, que se puede imprimir, y los cupos resultantes de cada turno publicado. |
| `N1.PRG.02.04` | Habilita o suspende la programación mediante publicación/suspensión de turnos. |

Pendiente: Citas todavía no usa los cupos publicados.

Persistencia actual: ajustes del sistema de OpenMRS `sihsalus.staffScheduling.*`, uno por profesional y mes (ver el README).

Recomendación backend: crear `.omod` dedicado si se requiere auditoría de nivel productivo, integración externa o reglas complejas de concurrencia.
