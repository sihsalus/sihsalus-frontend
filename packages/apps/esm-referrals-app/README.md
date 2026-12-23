# SIHSALUS Referrals App

Lists the referrals of every patient and records their counter-referral.

It shares its data with the referral tab of Consulta Externa (`esm-atencion-ambulatoria-app`), which
owns the referral sheet and its PDF: encounter type `Referencia y Contrarreferencia` and the concepts
of form `CE-REF-001` in `sihsalus-content`. The list is read through FHIR (`Encounter` by type). The
counter-referral is saved as observations of the referral, from here or from the patient's chart,
with the same `counter-referral-modal`.

Privileges follow NT 018-MINSA/DGSP-V.01 (RM 751-2004/MINSA):

- `app:referencias`: see the list.
- `app:referencias.editar`: record the counter-referral received (9.4.2.1, referral unit or admission).
- `app:hoja.clinica.consultaExterna.editar`: refer a patient (8.2.2, whoever attends them).
