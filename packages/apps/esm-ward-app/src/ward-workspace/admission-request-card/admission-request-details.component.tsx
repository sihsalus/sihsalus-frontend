import { formatDatetime, parseDate, useConfig } from '@openmrs/esm-framework';
import { RowFact, RowFacts } from '@openmrs/esm-patient-common-lib';
import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { type WardConfigObject } from '../../config-schema';
import { type WardPatient } from '../../types';
import styles from '../../ward-patient-card/ward-patient-card.scss';
import cardStyles from './admission-request-card.scss';

/** Who asked for a place on the ward, when, from where and why. */
const AdmissionRequestDetails: React.FC<{ wardPatient: WardPatient }> = ({
  wardPatient: { inpatientAdmission, inpatientRequest },
}) => {
  const { t } = useTranslation();
  const { noteConceptUuid } = useConfig<WardConfigObject>();
  const { dispositionEncounter, dispositionObsGroup } = inpatientRequest;
  // The name of a provider in the server begins with the code of their account.
  const requesters = (dispositionEncounter?.encounterProviders ?? [])
    .map(({ provider }) => provider?.person?.display)
    .filter(Boolean);
  const notes = (dispositionObsGroup?.groupMembers ?? [])
    .filter(({ concept }) => concept?.uuid === noteConceptUuid)
    .map(({ value }) => String(value));
  const origin = inpatientAdmission?.currentInpatientLocation?.display ?? dispositionEncounter?.location?.display;

  return (
    <div className={classNames(styles.wardPatientCardRow, cardStyles.details)}>
      <RowFacts>
        {dispositionEncounter?.encounterDatetime ? (
          <RowFact name={t('requestedOn', 'Requested on')}>
            {formatDatetime(parseDate(dispositionEncounter.encounterDatetime))}
          </RowFact>
        ) : null}
        {origin ? <RowFact name={t('comesFrom', 'Comes from')}>{origin}</RowFact> : null}
        {requesters.length ? <RowFact name={t('requestedBy', 'Requested by')}>{requesters.join(', ')}</RowFact> : null}
        {notes.length ? <RowFact name={t('note', 'Note')}>{notes.join('\n')}</RowFact> : null}
      </RowFacts>
    </div>
  );
};

export default AdmissionRequestDetails;
