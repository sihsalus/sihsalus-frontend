import { formatDate, parseDate } from '@openmrs/esm-framework';
import type { Order } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { useOrderNotes } from '../hooks/useOrderNotes';
import OrderNotes from './order-notes.component';

/** How to take a medication, for what, and how much was asked for. */
const MedicationRecord: React.FC<{ medication: Order }> = ({ medication }) => {
  const { t } = useTranslation();
  const getNotes = useOrderNotes();
  const {
    concept,
    dateStopped,
    dose,
    doseUnits,
    dosingInstructions,
    drug,
    duration,
    durationUnits,
    frequency,
    numRefills,
    route,
  } = medication;

  const notes = [
    {
      label: t('medication', 'Medication'),
      value: [drug?.display ?? concept?.display, drug?.strength, drug?.dosageForm?.display],
    },
    {
      label: t('dose', 'Dose'),
      value: [
        dose && [dose, doseUnits?.display].filter(Boolean).join(' '),
        route?.display,
        frequency?.display,
        duration
          ? t('medicationDurationAndUnit', 'for {{duration}} {{durationUnit}}', {
              duration,
              durationUnit: durationUnits?.display,
            })
          : t('medicationIndefiniteDuration', 'Indefinite duration'),
        dosingInstructions,
      ],
    },
    { label: t('refills', 'Refills'), value: [numRefills] },
    { label: t('endDate', 'End date'), value: [dateStopped && formatDate(parseDate(dateStopped))] },
  ]
    .map(({ label, value }) => ({ label, value: value.filter(Boolean).join(' · ') }))
    .filter(({ value }) => value);

  return <OrderNotes notes={[...notes, ...getNotes(medication)]} />;
};

export default MedicationRecord;
