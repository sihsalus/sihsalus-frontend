import { SkeletonText } from '@carbon/react';
import { getCoreTranslation } from '@openmrs/esm-framework';
import React from 'react';

import { getObservationAnswer, getObservationQuestion } from '../observations/observation-answer';
import styles from './encounter-answers.scss';
import { type EncounterAnswer, useEncounterAnswers } from './form-encounters.resource';

const AnswerList: React.FC<{ answers: Array<EncounterAnswer> }> = ({ answers }) => (
  <dl className={styles.answers}>
    {answers.map((answer) => (
      <div key={answer.uuid}>
        <dt>{getObservationQuestion(answer)}</dt>
        <dd>
          {answer.groupMembers?.length ? <AnswerList answers={answer.groupMembers} /> : getObservationAnswer(answer)}
        </dd>
      </div>
    ))}
  </dl>
);

/** What was answered in the form of an encounter. It is read when it is shown. */
export const EncounterAnswers: React.FC<{ encounterUuid: string }> = ({ encounterUuid }) => {
  const { answers, error, isLoading } = useEncounterAnswers(encounterUuid);

  if (isLoading) {
    return <SkeletonText lineCount={3} paragraph />;
  }

  if (error) {
    return <p role="alert">{getCoreTranslation('detailsNotLoaded')}</p>;
  }

  if (!answers?.length) {
    return <p>{getCoreTranslation('noAnswers')}</p>;
  }

  return <AnswerList answers={answers} />;
};
