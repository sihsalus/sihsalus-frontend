import { useConfig } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import React from 'react';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from '../../../config-schema';
import { postnatalCareEditPrivilege } from '../../../constants';
import { useDelivery } from '../../../hooks/useDelivery';
import { usePostpartumControls } from '../../../hooks/useRecordedControls';
import CareSummaryTable, { type ControlRow } from '../../../ui/care-summary-table/care-summary-table.component';

/** What OBST-009 records, control by control, and how long after the delivery each one was. */
const PostpartumControlTable: React.FC<{ patientUuid: string }> = ({ patientUuid }) => {
  const { t } = useTranslation('@sihsalus/esm-salud-materna-app');
  const { controlConcepts: concepts, formsList } = useConfig<ConfigObject>();
  const controls = usePostpartumControls(patientUuid);
  const { deliveryDate, error, isLoading } = useDelivery(patientUuid);

  const rows: ControlRow[] = [
    {
      id: 'daysAfterDelivery',
      label: t('daysAfterDelivery', 'Days after the delivery'),
      render: ({ date }) => {
        const days = deliveryDate ? dayjs(date).startOf('day').diff(dayjs(deliveryDate).startOf('day'), 'day') : -1;
        return days >= 0 ? String(days) : '';
      },
    },
    {
      id: 'bloodPressure',
      label: t('bloodPressureMmHg', 'Blood pressure (mmHg)'),
      concepts: [concepts.systolicBloodPressure, concepts.diastolicBloodPressure],
    },
    { id: 'pulse', label: t('pulsePerMinute', 'Pulse (per minute)'), concepts: [concepts.pulse] },
    { id: 'temperature', label: t('temperatureCelsius', 'Temperature (°C)'), concepts: [concepts.temperature] },
    {
      id: 'respiratoryRate',
      label: t('respiratoryRatePerMinute', 'Respiratory rate (per minute)'),
      concepts: [concepts.respiratoryRate],
    },
    { id: 'weight', label: t('weightKg', 'Weight (kg)'), concepts: [concepts.weight] },
    { id: 'height', label: t('heightCm', 'Height (cm)'), concepts: [concepts.height] },
    { id: 'anamnesis', label: t('anamnesis', 'Anamnesis'), concepts: [concepts.anamnesis] },
    { id: 'symptoms', label: t('mainSymptoms', 'Main signs and symptoms'), concepts: [concepts.mainSymptoms] },
    { id: 'generalState', label: t('generalState', 'General state'), concepts: [concepts.generalState] },
    { id: 'skin', label: t('skinAndMucosa', 'Skin and mucosa'), concepts: [concepts.skinAndMucosa] },
    { id: 'chest', label: t('chest', 'Chest'), concepts: [concepts.chest] },
    { id: 'abdomen', label: t('abdomen', 'Abdomen'), concepts: [concepts.abdomen] },
    { id: 'genitalia', label: t('externalGenitalia', 'External genitalia'), concepts: [concepts.externalGenitalia] },
    { id: 'vaginalExam', label: t('vaginalExam', 'Vaginal exam'), concepts: [concepts.vaginalExam] },
    { id: 'lowerLimbs', label: t('lowerLimbs', 'Lower limbs'), concepts: [concepts.lowerLimbs] },
    { id: 'diagnosis', label: t('diagnosis', 'Diagnosis'), concepts: [concepts.diagnosis] },
    { id: 'vitaminA', label: t('vitaminA', 'Vitamin A'), concepts: [concepts.vitaminA] },
    {
      id: 'effectiveBirthPlan',
      label: t('effectiveBirthPlan', 'Birth plan carried out'),
      concepts: [concepts.effectiveBirthPlan],
    },
    {
      id: 'ferrousSulfate',
      label: t('ferrousSulfateDoses', 'Ferrous sulfate (doses)'),
      concepts: [concepts.ferrousSulfateDoses],
    },
    { id: 'nextAppointment', label: t('nextAppointment', 'Next appointment'), concepts: [concepts.nextAppointment] },
    { id: 'signature', label: t('signature', 'Signature'), concepts: [concepts.signature] },
  ];

  return (
    <CareSummaryTable
      {...controls}
      editPrivilege={postnatalCareEditPrivilege}
      emptyStateText={t('postpartumControls_lower', 'postpartum controls')}
      error={controls.error ?? error}
      formUuid={formsList.postpartumControl}
      help={
        deliveryDate
          ? undefined
          : t(
              'noDeliveryDate',
              'No delivery date is recorded for this pregnancy, so the days until each control cannot be counted.',
            )
      }
      isLoading={controls.isLoading || isLoading}
      patientUuid={patientUuid}
      rows={rows}
      title={t('postpartumControls', 'Postpartum controls')}
    />
  );
};

export default PostpartumControlTable;
