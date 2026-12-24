/**
 * Who the patient is: the name, which opens the clinical history, and how to find it (HC number and
 * document). It also warns when the patient is not identified yet or cannot communicate.
 */

import { Tag } from '@carbon/react';
import { ConfigurableLink, useConfig } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { getAgeAndSex } from '../../../components/patient-summary.component';
import type { Config } from '../../../config-schema';
import { type EmergencyQueueEntry } from '../../../resources/emergency.resource';
import {
  getQueueEntryCommunicationProblem,
  getQueueEntryDocument,
  getQueueEntryIdentificationStatus,
  getQueueEntryMedicalRecordNumber,
  isIdentificationIncomplete,
} from '../emergency-queue-identity.utils';
import styles from './emergency-queue-name-cell.scss';

/** Shared props interface for all emergency queue table cell components. */
export interface EmergencyQueueTableCellProps {
  queueEntry: EmergencyQueueEntry;
}

export const EmergencyQueueNameCell: React.FC<EmergencyQueueTableCellProps> = ({ queueEntry }) => {
  const { t } = useTranslation();
  const { patientRegistration } = useConfig<Config>();
  const { patient } = queueEntry;

  const medicalRecordNumber = getQueueEntryMedicalRecordNumber(queueEntry);
  const document = getQueueEntryDocument(queueEntry);
  const identificationStatus = getQueueEntryIdentificationStatus(queueEntry, patientRegistration);
  const communicationProblem = getQueueEntryCommunicationProblem(queueEntry);
  const details = [
    ...getAgeAndSex(patient),
    medicalRecordNumber && t('shortMedicalRecordNumber', 'HC {{number}}', { number: medicalRecordNumber }),
    document && `${document.identifierType.display} ${document.identifier}`,
  ];

  return (
    <div className={styles.patient}>
      <ConfigurableLink to={`${globalThis.spaBase}/patient/${patient.uuid}/chart`}>
        {patient.person?.display || patient.display}
      </ConfigurableLink>
      <p className={styles.details}>{details.filter(Boolean).join(' · ')}</p>
      {(isIdentificationIncomplete(identificationStatus) || communicationProblem) && (
        <div className={styles.warnings}>
          {isIdentificationIncomplete(identificationStatus) && (
            <Tag size="sm" type="outline">
              {t('identificationWithStatus', 'Identificación: {{status}}', { status: identificationStatus })}
            </Tag>
          )}
          {communicationProblem && (
            <Tag size="sm" type="outline">
              {communicationProblem}
            </Tag>
          )}
        </div>
      )}
    </div>
  );
};
