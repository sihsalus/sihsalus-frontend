# SIHSALUS Referrals App

Lists the referrals of every patient and records their counter-referral.

It shares its data with the referral tab of Consulta Externa (`esm-atencion-ambulatoria-app`), which
owns the referral sheet and its PDF: encounter type `Referencia y Contrarreferencia` and the concepts
of form `CE-REF-001` in `sihsalus-content`. The list is read through FHIR (`Encounter` by type). The
counter-referral is saved as observations of the referral, from here or from the patient's chart,
with the same `counter-referral-modal`.

Access requires `app:referencias`; referring and recording a counter-referral also require
`app:hoja.clinica.consultaExterna.editar`.
