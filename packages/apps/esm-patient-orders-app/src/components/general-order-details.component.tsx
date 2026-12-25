import { InlineNotification, SkeletonText } from '@carbon/react';
import { formatDate, parseDate } from '@openmrs/esm-framework';
import type { Order } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useOrderNotes } from '../hooks/useOrderNotes';
import { useLabEncounter } from '../lab-results/lab-results.resource';
import styles from './general-order-details.scss';
import OrderNotes from './order-notes.component';

/** REST sends a coded value as an object, and a text or a number as it is. */
interface ResultObservation {
  uuid: string;
  voided?: boolean;
  concept?: { display?: string; name?: { name?: string } };
  groupMembers?: Array<ResultObservation> | null;
  obsDatetime?: string;
  value?: unknown;
}

const getName = ({ concept }: ResultObservation) => concept?.display ?? concept?.name?.name ?? '';

const getValue = ({ value }: ResultObservation) =>
  String((value && typeof value === 'object' ? (value as { display?: string }).display : value) ?? '');

/** The observations that hold a value. The server returns those of a group in any order. */
function getResults(observations: Array<ResultObservation>): Array<ResultObservation> {
  return observations
    .filter(({ voided }) => !voided)
    .flatMap((observation) => (observation.groupMembers?.length ? getResults(observation.groupMembers) : [observation]))
    .filter(getValue)
    .sort((a, b) => getName(a).localeCompare(getName(b)));
}

/** Orders that are answered in words, such as imaging exams and consultations with other specialties. */
const GeneralOrderDetails: React.FC<{ order: Order }> = ({ order }) => {
  const { t } = useTranslation();
  const getNotes = useOrderNotes();
  const { encounter, error, isLoading } = useLabEncounter(order.encounter?.uuid);
  const observations = (encounter?.obs ?? []) as unknown as Array<ResultObservation & { order?: { uuid: string } }>;
  const results = getResults(observations.filter((observation) => observation.order?.uuid === order.uuid));

  return (
    <>
      <OrderNotes notes={getNotes(order)} />
      {isLoading ? (
        <SkeletonText lineCount={2} paragraph />
      ) : error ? (
        <InlineNotification
          hideCloseButton
          kind="error"
          lowContrast
          title={t('resultUnavailable', 'The result could not be loaded.')}
        />
      ) : results.length ? (
        <dl className={styles.results}>
          {results.map((result) => (
            <div key={result.uuid}>
              <dt>{getName(result)}</dt>
              <dd>{getValue(result)}</dd>
            </div>
          ))}
          {results[0].obsDatetime && (
            <div>
              <dt>{t('resultDate', 'Result date')}</dt>
              <dd>{formatDate(parseDate(results[0].obsDatetime))}</dd>
            </div>
          )}
        </dl>
      ) : (
        order.fulfillerStatus !== 'DECLINED' && (
          <p className={styles.noResult}>{t('noResultYet', 'There is no result yet.')}</p>
        )
      )}
    </>
  );
};

export default GeneralOrderDetails;
