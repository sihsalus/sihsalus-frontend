import { InlineNotification, SkeletonText } from '@carbon/react';
import { formatDate, parseDate } from '@openmrs/esm-framework';
import { type Order, splitOrderPriority } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useLabEncounter } from '../lab-results/lab-results.resource';
import styles from './general-order-details.scss';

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
  const { encounter, error, isLoading } = useLabEncounter(order.encounter?.uuid);
  const isRejected = order.fulfillerStatus?.toUpperCase() === 'DECLINED';
  const observations = (encounter?.obs ?? []) as unknown as Array<ResultObservation & { order?: { uuid: string } }>;
  const results = getResults(observations.filter((observation) => observation.order?.uuid === order.uuid));

  const request = [
    { label: t('presumptiveDiagnosis', 'Presumptive diagnosis'), value: order.orderReasonNonCoded },
    { label: t('instructions', 'Instructions'), value: splitOrderPriority(order.instructions).instructions },
    { label: t('reasonForDecline', 'Reason for decline'), value: isRejected ? order.fulfillerComment : null },
  ].filter(({ value }) => value);

  return (
    <div className={styles.order}>
      {request.length > 0 && (
        <dl className={styles.request}>
          {request.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {isLoading ? (
        <SkeletonText lineCount={2} paragraph role="progressbar" />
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
        !isRejected && <p>{t('noResultYet', 'There is no result yet.')}</p>
      )}
    </div>
  );
};

export default GeneralOrderDetails;
