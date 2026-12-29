/**
 * Laboratory groups published by sihsalus-content (03_SIHSALUS_laboratorio).
 * Together they cover every member of "Ordenabilidad de Pruebas", the orderable catalog.
 */
export const labGroupUuids = {
  completeBloodCount: '24305e8e-f3dc-4ac6-bf87-e4f11f3b970e', // Hemograma completo
  wrightStain: '968c8a41-ab1b-426c-86ee-761b88c26e40', // Tinción con colorante de Wright
  serumChemistry: '339febfd-699e-4a26-927f-1f9a7780bb5e', // Panel de Química del Suero
  liverProfile: '6b89a91e-3e0f-49fa-9985-76ff2c71015b', // Perfil Hepático
  lipidProfile: '764afc70-86b5-4686-ac45-4655cacb2404', // Perfil Lipídico
  bloodTyping: '1bcb541a-55e8-4c5d-83fb-d121a9d54d9d', // Pruebas de Tipificación Sanguínea
  urinalysis: '7e750f3a-8d5c-45b1-8e94-ebf850208e35', // Examen completo de orina
  stoolPanel: 'df144cc2-6718-4005-9881-f39eafd73315', // Examen de heces (panel)
  stoolParasitology: 'bb3af485-89b6-4c04-848c-8d024a6b4a7a', // Examen Parasitológico en heces
  stoolLeukocytes: '654b11a8-a326-45c9-885e-2fae6143404a', // Reacción Inflamatoria
  koh: 'ef0a9d25-658b-466b-9b7e-4571673b28b0', // Prueba de KOH
  syphilisRpr: '656df17d-fcb7-4e72-a7cd-8748df435ed4', // Prueba de Sífilis RPR
  crpLatex: '7969c932-60db-4a38-8723-2f3a5bba8c16', // Prueba de Látex PCR Directo
  other: '241eb982-1fdd-4183-a2b5-763f5ce2d528', // Otras Pruebas de Laboratorio
} as const;

/** Groups offered to filter orders and the orderable catalog. */
export const labGroupFilterUuids: Array<string> = Object.values(labGroupUuids);

/** Roots of the results tree. The liver and lipid profiles are already members of "Otras Pruebas". */
export const labResultGroupUuids: Array<string> = labGroupFilterUuids.filter(
  (uuid) => uuid !== labGroupUuids.liverProfile && uuid !== labGroupUuids.lipidProfile,
);

/** Groups requested as a single order for the whole examination. */
export const wholeExaminationUuids: Array<string> = [
  labGroupUuids.completeBloodCount,
  labGroupUuids.urinalysis,
  labGroupUuids.bloodTyping,
  labGroupUuids.stoolParasitology,
  labGroupUuids.stoolLeukocytes,
  labGroupUuids.koh,
];
