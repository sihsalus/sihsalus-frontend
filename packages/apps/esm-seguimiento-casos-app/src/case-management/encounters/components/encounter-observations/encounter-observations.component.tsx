import { SkeletonText } from '@carbon/react';
import React from 'react';
import { useTranslation } from 'react-i18next';

import type { Observation } from '../../../../types';
import { useEncounterObservations } from '../../case-encounters.resource';

import styles from './encounter-observations.scss';

type ObservationSummary = Pick<Observation, 'uuid' | 'display'> & {
  concept: { display?: string };
  groupMembers?: Array<ObservationSummary> | null;
};

/** The server describes an observation as `concept: value`, and the name of a concept may have a colon too. */
function getValue({ concept, display = '' }: ObservationSummary) {
  const prefix = `${concept.display}: `;
  return display.startsWith(prefix) ? display.slice(prefix.length) : display;
}

const ObservationList: React.FC<{ observations: Array<ObservationSummary> }> = ({ observations }) => (
  <dl className={styles.observations}>
    {observations.map((observation) => (
      <div key={observation.uuid}>
        <dt>{observation.concept.display}</dt>
        <dd>
          {observation.groupMembers?.length ? (
            <ObservationList observations={observation.groupMembers} />
          ) : (
            getValue(observation)
          )}
        </dd>
      </div>
    ))}
  </dl>
);

const EncounterObservations: React.FC<{ encounterUuid: string }> = ({ encounterUuid }) => {
  const { t } = useTranslation();
  const { observations, error, isLoading } = useEncounterObservations(encounterUuid);

  if (isLoading) {
    return <SkeletonText lineCount={3} paragraph />;
  }

  if (error) {
    return <p role="alert">{t('observationsNotLoaded', 'The details of this encounter could not be loaded.')}</p>;
  }

  if (!observations?.length) {
    return <p>{t('noObservationsFound', 'No observations found')}</p>;
  }

  return <ObservationList observations={observations} />;
};

export default EncounterObservations;
