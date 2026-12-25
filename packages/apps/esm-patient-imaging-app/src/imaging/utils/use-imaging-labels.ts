import { getOrderPriority, type OrderPriority } from '@openmrs/esm-patient-common-lib';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { DicomStudy, RequestProcedure, Series } from '../../types';
import { formatDicomDate, formatDicomPersonName, getRequestedExam, normalizeRequestStatus } from './help';

/** Names, in the user's language, for the codes and incomplete values stored by the imaging module. */
export function useImagingLabels() {
  const { t } = useTranslation();

  return useMemo(() => {
    const modalities: Record<string, string> = {
      BMD: t('modalityBoneDensitometry', 'Bone densitometry'),
      CR: t('modalityComputedRadiography', 'Computed radiography'),
      CT: t('modalityComputedTomography', 'Computed tomography'),
      DX: t('modalityDigitalRadiography', 'Digital radiography'),
      IO: t('modalityIntraoralRadiography', 'Intraoral dental radiography'),
      MG: t('modalityMammography', 'Mammography'),
      MR: t('modalityMagneticResonance', 'Magnetic resonance'),
      NM: t('modalityNuclearMedicine', 'Nuclear medicine'),
      OP: t('modalityOphthalmicPhotography', 'Ophthalmic photography'),
      PR: t('modalityPresentationState', 'Presentation state'),
      PT: t('modalityPositronEmission', 'Positron emission tomography'),
      PX: t('modalityPanoramicRadiography', 'Panoramic dental radiography'),
      RF: t('modalityFluoroscopy', 'Fluoroscopy'),
      SC: t('modalitySecondaryCapture', 'Imported image'),
      SR: t('modalityStructuredReport', 'Structured report'),
      US: t('modalityUltrasound', 'Ultrasound'),
      XA: t('modalityAngiography', 'Angiography'),
      XC: t('modalityClinicalPhotography', 'Clinical photography'),
    };
    // `low` and `medium` are no longer offered, but earlier requests keep them.
    const priorities: Record<string, string> = {
      high: t('priorityUrgent', 'Urgent'),
      low: t('priorityLow', 'Low'),
      medium: t('priorityMedium', 'Medium'),
      routine: t('priorityRoutine', 'Routine'),
      stat: t('priorityEmergency', 'Emergency'),
    };
    const orderPriorities: Record<OrderPriority, string> = {
      emergency: priorities.stat,
      urgent: priorities.high,
      minorUrgency: t('priorityMinorUrgency', 'Minor urgency'),
      routine: priorities.routine,
      scheduled: t('priorityScheduled', 'Scheduled'),
    };
    const requestStatuses: Record<string, string> = {
      completed: t('requestCompleted', 'Completed'),
      progress: t('requestInProgress', 'In progress'),
      scheduled: t('requestToSchedule', 'To be scheduled'),
    };
    const stepStatuses: Record<string, string> = {
      completed: t('examPerformed', 'Performed'),
      'in progress': t('examInProgress', 'Being performed'),
      rejected: t('examNotPerformed', 'Not performed'),
      scheduled: t('examScheduled', 'Scheduled'),
    };

    const comparisonFields: Record<string, string> = {
      AccessionNumber: t('accessionNumber', 'Request number'),
      Modality: t('modality', 'Type of exam'),
      PatientBirthDate: t('birthDate', 'Date of birth'),
      PatientID: t('patientIdentifier', 'Patient identifier'),
      PatientName: t('patient', 'Patient'),
      PerformedProcedureStepDescription: t('exam', 'Exam'),
      RequestingPhysician: t('requestingPhysician', 'Requested by'),
      ScheduledPerformingPhysician: t('scheduledPerformingPhysician', 'Responsible professional'),
      StationName: t('device', 'Device'),
    };

    const modality = (code?: string | null) => modalities[(code ?? '').trim().toUpperCase()] ?? (code ?? '').trim();
    const studyName = (study: DicomStudy) =>
      study.studyDescription?.trim() || t('unnamedStudy', 'Study without description');

    return {
      comparisonField: (tag: string) => comparisonFields[tag] ?? tag,
      comparisonValue: (tag: string, value?: string | null) => {
        if (tag === 'Modality') return modality(value);
        if (tag === 'PatientBirthDate') return formatDicomDate(value);
        return /Name$|Physician$/.test(tag) && tag !== 'StationName'
          ? formatDicomPersonName(value)
          : (value ?? '').trim();
      },
      modality,
      orderPriority: (order: Parameters<typeof getOrderPriority>[0]) => orderPriorities[getOrderPriority(order)],
      priority: (value?: string | null) => priorities[(value ?? '').trim().toLowerCase()] ?? (value ?? '').trim(),
      requestStatus: (value?: string | null) => requestStatuses[normalizeRequestStatus(value)] ?? (value ?? '').trim(),
      stepStatus: (value?: string | null) => stepStatuses[(value ?? '').trim().toLowerCase()] ?? (value ?? '').trim(),
      requestName: (request: RequestProcedure) =>
        getRequestedExam(request) ||
        t('requestWithNumber', 'Request {{number}}', {
          number: request.accessionNumber,
          interpolation: { escapeValue: false },
        }),
      seriesName: (series: Series) =>
        series.seriesDescription?.trim() ||
        modality(series.modality) ||
        t('unnamedSeries', 'Series without description'),
      studyName,
      studyNameWithDate: (study: DicomStudy) =>
        [studyName(study), formatDicomDate(study.studyDate)].filter(Boolean).join(', '),
    };
  }, [t]);
}
