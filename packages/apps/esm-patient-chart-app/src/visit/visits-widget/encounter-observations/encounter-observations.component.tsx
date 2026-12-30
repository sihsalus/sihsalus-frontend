import { SkeletonText } from '@carbon/react';
import { useConfig } from '@openmrs/esm-framework';
import { getObservationAnswer } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { type Observation } from '../visit.resource';

import styles from './styles.scss';

interface EncounterObservationsProps {
  observations?: Array<Observation> | null;
}

const EncounterObservations: React.FC<EncounterObservationsProps> = ({ observations }) => {
  const { t } = useTranslation();
  const { obsConceptUuidsToHide = [] } = useConfig();

  if (!observations) {
    return <SkeletonText />;
  }

  const filteredObservations = obsConceptUuidsToHide.length
    ? observations.filter((obs) => {
        return !obsConceptUuidsToHide.includes(obs?.concept?.uuid);
      })
    : observations;

  if (filteredObservations.length > 0) {
    return (
      <div className={styles.observation}>
        {filteredObservations.map((obs) => {
          if (obs.groupMembers) {
            return (
              <React.Fragment key={obs.uuid}>
                <span className={styles.parentConcept}>{obs.concept.display}</span>
                <span />
                {obs.groupMembers.map((member) => (
                  <React.Fragment key={member.uuid}>
                    <span className={styles.childConcept}>{member.concept.display}</span>
                    <span>{getObservationAnswer(member)}</span>
                  </React.Fragment>
                ))}
              </React.Fragment>
            );
          }

          return (
            <React.Fragment key={obs.uuid}>
              <span>{obs.concept.display}</span>
              <span>{getObservationAnswer(obs)}</span>
            </React.Fragment>
          );
        })}
      </div>
    );
  }

  return (
    <div className={styles.observation}>
      <p>{t('noObservationsFound', 'No observations found')}</p>
    </div>
  );
};

export default EncounterObservations;
