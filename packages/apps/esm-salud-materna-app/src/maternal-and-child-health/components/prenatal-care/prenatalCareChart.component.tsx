import { useConfig } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from '../../../config-schema';
import { prenatalCareEditPrivilege } from '../../../constants';
import { usePrenatalControls } from '../../../hooks/useRecordedControls';
import CareSummaryTable, { type ControlRow } from '../../../ui/care-summary-table/care-summary-table.component';

/** What OBST-003 records, control by control. */
const PrenatalCareChart: React.FC<{ patientUuid: string }> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-salud-materna-app');
  const { controlConcepts: concepts, formsList } = useConfig<ConfigObject>();
  const controls = usePrenatalControls(patientUuid);

  const rows: ControlRow[] = [
    { id: 'weeks', label: t('gestationalAgeWeeks', 'Gestational age (weeks)'), concepts: [concepts.gestationalAge] },
    { id: 'weight', label: t('weightKg', 'Weight (kg)'), concepts: [concepts.weight] },
    { id: 'weightGain', label: t('weightGainKg', 'Weight gain (kg)'), concepts: [concepts.weightGain] },
    { id: 'height', label: t('heightCm', 'Height (cm)'), concepts: [concepts.height] },
    { id: 'bmi', label: t('bodyMassIndex', 'Body mass index'), concepts: [concepts.bodyMassIndex] },
    {
      id: 'bloodPressure',
      label: t('bloodPressureMmHg', 'Blood pressure (mmHg)'),
      concepts: [concepts.systolicBloodPressure, concepts.diastolicBloodPressure],
    },
    { id: 'pulse', label: t('pulsePerMinute', 'Pulse (per minute)'), concepts: [concepts.pulse] },
    { id: 'temperature', label: t('temperatureCelsius', 'Temperature (°C)'), concepts: [concepts.temperature] },
    { id: 'uterineHeight', label: t('uterineHeightCm', 'Uterine height (cm)'), concepts: [concepts.uterineHeight] },
    {
      id: 'fetalHeartRate',
      label: t('fetalHeartRatePerMinute', 'Fetal heart rate (per minute)'),
      concepts: [concepts.fetalHeartRate],
    },
    { id: 'fetalMovement', label: t('fetalMovement', 'Fetal movement'), concepts: [concepts.fetalMovement] },
    { id: 'fetalLie', label: t('fetalLie', 'Fetal lie'), concepts: [concepts.fetalLie] },
    {
      id: 'fetalPresentation',
      label: t('fetalPresentation', 'Fetal presentation'),
      concepts: [concepts.fetalPresentation],
    },
    { id: 'fetalPosition', label: t('fetalPosition', 'Fetal position'), concepts: [concepts.fetalPosition] },
    { id: 'proteinuria', label: t('proteinuria', 'Proteinuria'), concepts: [concepts.proteinuria] },
    { id: 'edema', label: t('edema', 'Edema'), concepts: [concepts.edema] },
    { id: 'reflexes', label: t('tendonReflexes', 'Tendon reflexes'), concepts: [concepts.tendonReflexes] },
    { id: 'nipples', label: t('nippleExam', 'Nipple exam'), concepts: [concepts.nippleExam] },
    {
      id: 'ironFolicAcid',
      label: t('ironFolicAcidTablets', 'Iron and folic acid prescribed (tablets)'),
      concepts: [concepts.ironFolicAcidTablets],
    },
    {
      id: 'folicAcid',
      label: t('folicAcidTablets', 'Folic acid prescribed (tablets)'),
      concepts: [concepts.folicAcidTablets],
    },
    {
      id: 'calcium',
      label: t('calciumTablets', 'Calcium prescribed (tablets)'),
      concepts: [concepts.calciumTablets],
    },
    { id: 'counseling', label: t('counseling', 'Counseling'), concepts: [concepts.counseling] },
    { id: 'ultrasound', label: t('controlUltrasound', 'Control ultrasound'), concepts: [concepts.controlUltrasound] },
    {
      id: 'ultrasoundWeeks',
      label: t('ultrasoundGestationalAgeWeeks', 'Gestational age by ultrasound (weeks)'),
      concepts: [concepts.ultrasoundGestationalAge],
    },
    {
      id: 'biophysicalProfile',
      label: t('biophysicalProfile', 'Fetal biophysical profile'),
      concepts: [concepts.biophysicalProfile],
    },
    { id: 'homeVisit', label: t('homeVisit', 'Home visit'), concepts: [concepts.homeVisit] },
    { id: 'birthPlan', label: t('birthPlan', 'Plan de Parto'), concepts: [concepts.birthPlan] },
    { id: 'nextAppointment', label: t('nextAppointment', 'Next appointment'), concepts: [concepts.nextAppointment] },
  ];

  return (
    <CareSummaryTable
      {...controls}
      editPrivilege={prenatalCareEditPrivilege}
      emptyStateText={t('prenatalControls_lower', 'prenatal controls')}
      formUuid={formsList.atencionPrenatal}
      patientUuid={patientUuid}
      rows={rows}
      title={t('prenatalControls', 'Prenatal controls')}
    />
  );
};

export default PrenatalCareChart;
