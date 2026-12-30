# Emergency Workflow Module

Ingreso, triaje y prioridad de los pacientes de emergencia, según la Norma Técnica de Salud de los
Servicios de Emergencia (NTS 042-MINSA/DGSP-V.01, RM 386-2006/MINSA). La RM 625-2026/MINSA, de julio de 2026,
reemplazó sus definiciones y sus anexos 1, 4 y 7: de cuatro prioridades pasó a cinco.

## Estructura

```
emergency-workflow/
├── emergency-workflow-workspace.tsx     # Panel de ingreso: visita, cola y confirmación
├── patient-search-registration.*        # Búsqueda / registro de paciente (incluye modo no identificado)
├── triage-problems.ts                   # Problemas del Anexo 4 de la norma, con su prioridad
├── components/
│   ├── initial-priority-selector.*      # Clasificación al ingreso (Emergencia / Urgencia)
│   ├── priority-selector.*              # Prioridad I–V
│   └── visit-reason-field.*             # Motivo de consulta, con los problemas de la norma que coinciden
├── steps/
│   └── confirmation-step.*              # Confirmación del ingreso
├── hooks/
│   ├── useEmergencyVisit.ts             # Crea o recupera la visita de emergencia
│   └── useTriageForm.ts                 # Abre los signos vitales de triaje y luego pide la prioridad
└── utils/
    ├── priority-calculator.ts           # Prioridad que sugieren los signos vitales, por edad
    └── triage-validator.ts              # Signos vitales que faltan medir
```

La ventana que asigna o cambia la prioridad es `src/modals/assign-priority.modal.tsx`.

## Flujo

1. **Ingreso.** Se busca o registra al paciente y se elige, sin opción marcada de antemano:
   - `Emergencia` (riesgo inminente de muerte): pasa directo a atención con Prioridad I. La tabla avisa
     `Sin triaje` hasta que se registren sus signos vitales.
   - `Urgencia`: pasa a la cola de triaje.
2. **Triaje.** Se registran los signos vitales en el formulario compartido (`esm-patient-vitals-app`,
   perfil `emergency-triage`). Al guardarlos se abre la ventana de prioridad.
3. **Prioridad.** Quien hace el triaje escribe el motivo de consulta y elige la prioridad. El sistema
   solo sugiere y dice por qué. Elegir una menos urgente que la sugerida, o que la actual, pide una
   explicación. Desde la cola de triaje, el paciente pasa a atención; si ya está en atención, la prioridad
   cambia sin moverlo ni cambiar su estado.

El motivo de consulta y la explicación se guardan en el comentario de la entrada de la cola
(`src/utils/priority-comment.ts`).

## La visita

El servidor admite una sola visita abierta por paciente, y el triaje solo se guarda en una visita de
emergencia. Si el paciente tiene abierta la de otro servicio, se pregunta antes de cerrarla; si la persona
no acepta, nada cambia. Se cierra con `clinicalvisitclosure` del servidor, después de su último registro.
Una visita de emergencia de más de 24 horas sin nadie en la cola se trata igual.

## Prioridad sugerida

Manda la más urgente entre la de los signos vitales y la del motivo de consulta.

**Signos vitales** (`utils/priority-calculator.ts`):

| Signo | Lo que dice la norma vigente | Lo que se decidió aquí |
| --- | --- | --- |
| Glasgow | Menos de 9, I; de 9 a 12, II | 13 y 14, II |
| Saturación, niños | Menos de 90 %, I; menos de 94 %, II | |
| Saturación, adultos | Cianosis, I | 85 % o menos, I; 91 % o menos, II |
| Fiebre | Menos de 6 semanas, II; menos de 6 meses, III; más de 39 °C en niños, III; sin otros síntomas, V | II hasta los 2 meses; más de 39 °C, III a cualquier edad |
| Temperatura baja | Hipotermia sin compromiso de conciencia, III | 35 °C o menos; antes de los 2 meses, II |
| Respiración | Ineficaz, I; polipnea en niños, II | Menos de 10, o más de 35 desde los 12 años, I; polipnea según la OMS |
| Presión baja | Shock en niños, I; con pulso alterado, I; hipotensión, II | Menos de 60, 80 o 90 según la edad |
| Presión alta | Elevada sin síntomas, III; leve, IV | Desde 160/100, III; desde 140/90, IV |
| Pulso, niños | Taquicardia sin fiebre, II | Límites por edad de PALS; 60 o menos, I |

- Desde los 16 años se suma el NEWS2 (Royal College of Physicians, 2017): 7 o más, Prioridad I; 5 o 6, o un
  signo con 3 puntos, Prioridad II; 3 o 4, o un signo con 2 puntos, Prioridad III; menos, Prioridad IV. Antes
  de esa edad no se usa, porque un lactante sano saldría como crítico.
- Sin signos alterados no se sugiere ninguna prioridad.

Lo que la norma no define se decidió aquí y está marcado como `Criterion` en el código; requiere revisión clínica.

El Anexo 4 de 2006 tenía límites de pulso, presión y respiración por edad; el vigente ya no los trae.

**Motivo de consulta** (`triage-problems.ts`): los problemas del Anexo 4 vigente. Los que ese anexo no
menciona, como casi todos los del embarazo o la mordedura de serpiente, conservan la prioridad de 2006. Se pueden reemplazar con la opción
`triageProblems` de la configuración. Un texto libre no tiene prioridad sugerida.

## Tiempos de espera

Los límites de la norma son: Prioridad I, inmediata; II, 10 minutos; III, 30; IV, 60; V, 120; y 12 horas de
permanencia. Se cuentan desde la llegada, como el indicador del Anexo 1, y no desde el triaje, como dicen las
definiciones: así el aviso sale antes (`src/utils/waiting-time.ts`).
Hasta que el triaje asigne una prioridad se usa el límite de la Prioridad II.

## Paciente no identificado / incapaz

Este modo se usa cuando el paciente está inconsciente, comatoso, desorientado, no verbal, es menor sin datos o no puede dar datos confiables.

Campos esperados: estado de identificación (pendiente/parcial/confirmado/fusionado), condición de comunicación, tipo de responsable (incluye el vínculo y `Llegó sin acompañante`), nombre y edad del responsable, observaciones administrativas cuando apliquen.

El flujo no exige DNI, teléfono, dirección ni edad exacta para iniciar atención. Esos datos se actualizan después en registro de pacientes cuando el paciente se identifique o aparezca documentación confiable.
