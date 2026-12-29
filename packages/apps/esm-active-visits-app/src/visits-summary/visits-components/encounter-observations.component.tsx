import { SkeletonText } from '@carbon/react';
import { getObservationAnswer, getObservationQuestion } from '@openmrs/esm-patient-common-lib';
import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';

import styles from '../visit-detail-overview.scss';

interface RecordedObservation {
  concept?: { display?: string };
  display?: string;
  uuid: string;
  value?: unknown;
}

interface EncounterObservation extends RecordedObservation {
  groupMembers?: Array<RecordedObservation> | null;
}

interface EncounterObservationsProps {
  observations: Array<EncounterObservation>;
}

const EncounterObservations: React.FC<EncounterObservationsProps> = ({ observations }) => {
  const { t } = useTranslation();

  if (!observations) {
    return <SkeletonText />;
  }

  if (!observations.length) {
    return <p className={styles.caption01}>{t('noObservationsFound', 'No observations found')}</p>;
  }

  const renderObservation = (observation: RecordedObservation) => (
    <React.Fragment key={observation.uuid}>
      <span className={styles.caption01}>{getObservationQuestion(observation)}: </span>
      <span className={classNames(styles.bodyShort02, styles.text01)}>{getObservationAnswer(observation)}</span>
    </React.Fragment>
  );

  return (
    <div className={styles.observation}>
      {observations.map((observation) =>
        observation.groupMembers?.length ? (
          <React.Fragment key={observation.uuid}>
            <span className={classNames(styles.caption01, styles.text01)}>{getObservationQuestion(observation)}</span>
            <span />
            {observation.groupMembers.map(renderObservation)}
          </React.Fragment>
        ) : (
          renderObservation(observation)
        ),
      )}
    </div>
  );
};

export default EncounterObservations;
