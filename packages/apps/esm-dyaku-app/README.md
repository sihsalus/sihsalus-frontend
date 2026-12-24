# Pacientes en el MINSA (Dyaku)

Pantalla de Administración del sistema para buscar un paciente por DNI en un
servidor FHIR configurado, compararlo con SIH.SALUS y, si el usuario lo decide,
registrarlo o corregir los datos que marque.

**No implementa el intercambio IPS, consentimiento RENHICE, firma digital ni
acredita un SIHCE.** La compatibilidad del formato de un paciente no autoriza su
importación.

Antes de usarla contra una fuente real, el responsable institucional debe
confirmar la autorización y finalidad de esa transferencia. El flujo de visor
temporal descrito por MINSA en [consentimiento
RENHICE](https://dyaku.minsa.gob.pe/guides/InformedConsent.html) es diferente:
no debe usarse este importador para persistir o replicar los documentos IPS
recibidos mediante ese flujo.

## Acceso

- La página y su tarjeta exigen `app:administracionSistema`. La página lo
  comprueba al abrirse, también si se entra por la dirección.
- Registrar exige `Add Patients` y `Edit Patient Identifiers`; corregir, `Edit Patients`.
- `syncEnabled: false` deja la pantalla solo para comparar.

El contrato técnico, los límites y la validación están en
[src/dyaku-patients/README.md](src/dyaku-patients/README.md).
