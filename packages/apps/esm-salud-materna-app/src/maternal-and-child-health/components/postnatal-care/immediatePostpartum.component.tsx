import { useConfig } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from '../../../config-schema';
import { postnatalCareEditPrivilege } from '../../../constants';
import { useImmediatePostpartumControls } from '../../../hooks/useRecordedControls';
import CareSummaryTable, { type ControlRow } from '../../../ui/care-summary-table/care-summary-table.component';

/** The controls of the first hours, from OBST-006 and from the summary of the delivery. */
const ImmediatePostpartumTable: React.FC<{ patientUuid: string }> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-salud-materna-app');
  const { controlConcepts: concepts, formsList } = useConfig<ConfigObject>();
  const controls = useImmediatePostpartumControls(patientUuid);

  const rows: ControlRow[] = [
    {
      id: 'bloodPressure',
      label: t('bloodPressureMmHg', 'Blood pressure (mmHg)'),
      concepts: [concepts.systolicBloodPressure, concepts.diastolicBloodPressure],
    },
    { id: 'pulse', label: t('pulsePerMinute', 'Pulse (per minute)'), concepts: [concepts.pulse] },
    { id: 'temperature', label: t('temperatureCelsius', 'Temperature (°C)'), concepts: [concepts.temperature] },
    { id: 'involution', label: t('uterineInvolution', 'Uterine involution'), concepts: [concepts.uterineInvolution] },
    { id: 'lochia', label: t('lochia', 'Lochia'), concepts: [concepts.lochia] },
    { id: 'wound', label: t('surgicalWound', 'Surgical wound'), concepts: [concepts.surgicalWound] },
    { id: 'fluids', label: t('fluids', 'Fluids'), concepts: [concepts.fluids] },
    { id: 'observations', label: t('observations', 'Observations'), concepts: [concepts.observations] },
    { id: 'examiner', label: t('examiner', 'Examiner'), concepts: [concepts.signature] },
  ];

  return (
    <CareSummaryTable
      {...controls}
      editPrivilege={postnatalCareEditPrivilege}
      emptyStateText={t('immediatePostpartumControls_lower', 'controls of the immediate postpartum')}
      formUuid={formsList.immediatePostpartumPeriod}
      patientUuid={patientUuid}
      rows={rows}
      title={t('immediatePostpartum', 'Immediate postpartum')}
    />
  );
};

export default ImmediatePostpartumTable;
