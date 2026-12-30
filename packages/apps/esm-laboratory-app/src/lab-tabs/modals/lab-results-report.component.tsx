import {
  ClinicalReport,
  formatReportDate,
  type ProviderSignatureDetails,
  ReportDetails,
} from '@openmrs/esm-patient-common-lib';
import { Fragment, forwardRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { LabOrderResult, LabResultObservation } from '../../laboratory-results.resource';
import styles from './lab-result-actions.scss';

interface LabResultsReportProps {
  facilityName?: string;
  /** Identifier type of the medical record number. */
  medicalRecordTypeUuid: string;
  professional?: ProviderSignatureDetails;
  results: Array<LabOrderResult>;
}

/** Results ordered together, by the same professional, share one table. */
function groupByRequest(results: Array<LabOrderResult>) {
  const requests = new Map<string, Array<LabOrderResult>>();
  results.forEach((result) => {
    const key = `${result.order.encounter?.uuid} ${result.order.orderer?.uuid}`;
    requests.set(key, [...(requests.get(key) ?? []), result]);
  });
  return [...requests.entries()];
}

// The shared sheet names its data with the texts of this app:
// t('patient', 'Patient')
// t('medicalRecordNumber', 'Medical record no.')
// t('age', 'Age')
// t('sex', 'Sex')
// t('issuedOn', 'Issued on')
// t('professionalRegistration', 'Registration no.')
// t('signatureAndSeal', 'Signature and seal')
// t('signatureSealAndRegistration', 'Name, signature, seal and registration no.')
const LabResultsReport = forwardRef<HTMLDivElement, LabResultsReportProps>(
  ({ facilityName, medicalRecordTypeUuid, professional, results }, ref) => {
    const { t } = useTranslation();

    return (
      <ClinicalReport
        facilityName={facilityName}
        issuedOn={results.find(({ readOn }) => readOn)?.readOn}
        medicalRecordTypeUuid={medicalRecordTypeUuid}
        patient={results[0].order.patient}
        professional={professional}
        ref={ref}
        title={t('labResultsReport', 'Laboratory results')}
      >
        {groupByRequest(results).map(([key, request]) => {
          const { dateActivated, encounter, orderer } = request[0].order;
          return (
            <section key={key}>
              <ReportDetails
                items={[
                  { term: t('requestedBy', 'Requested by'), value: orderer?.person?.display ?? orderer?.display },
                  { term: t('service', 'Service'), value: encounter?.location?.display },
                  { term: t('requestedOn', 'Requested on'), value: formatReportDate(dateActivated) },
                ]}
              />
              <div className={styles.tableWrapper}>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">{t('test', 'Test')}</th>
                      <th scope="col">{t('result', 'Result')}</th>
                      <th scope="col">{t('units', 'Units')}</th>
                      <th scope="col">{t('referenceRange', 'Reference range')}</th>
                      <th scope="col">{t('resultDate', 'Result date')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {request.map(({ order, observation }) => (
                      <ObservationRows key={order.uuid} observation={observation} orderNumber={order.orderNumber} />
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
        <p className={styles.unitsSource}>{t('labReportUnitsSource', 'Units come from the test catalog.')}</p>
      </ClinicalReport>
    );
  },
);

// A bound such as "<21" can overlap the saved range. Flag only bounds wholly outside it.
function rangeFlag({ value, valueModifier, referenceRange }: LabResultObservation) {
  if (typeof value !== 'number') return null;

  const { lowNormal, hiNormal } = referenceRange ?? {};
  const modifier = valueModifier?.trim() ?? '';
  if (modifier === '<' || modifier === '<=' || modifier === '≤') {
    return lowNormal != null && (value < lowNormal || (value === lowNormal && modifier === '<')) ? 'low' : null;
  }
  if (modifier === '>' || modifier === '>=' || modifier === '≥') {
    return hiNormal != null && (value > hiNormal || (value === hiNormal && modifier === '>')) ? 'high' : null;
  }
  if (modifier !== '' && modifier !== '=') return null;
  if (lowNormal != null && value < lowNormal) return 'low';
  if (hiNormal != null && value > hiNormal) return 'high';
  return null;
}

function ObservationRows({ observation, orderNumber }: { observation: LabResultObservation; orderNumber?: string }) {
  const { t } = useTranslation();
  const { comment, concept, obsDatetime, referenceRange, value, valueModifier } = observation;
  const members = observation.groupMembers?.filter((member) => !member.voided);
  const name = (
    <>
      {concept.display}
      {orderNumber ? <small>{orderNumber}</small> : null}
      {comment ? (
        <small>
          {t('comment', 'Comment')}: {comment}
        </small>
      ) : null}
    </>
  );

  if (members?.length) {
    return (
      <>
        <tr>
          <th colSpan={5} scope="rowgroup">
            {name}
          </th>
        </tr>
        {members.map((member) => (
          <Fragment key={member.uuid}>
            <ObservationRows observation={member} />
          </Fragment>
        ))}
      </>
    );
  }

  const { lowNormal, hiNormal } = referenceRange ?? {};
  const range =
    lowNormal != null && hiNormal != null
      ? `${lowNormal} – ${hiNormal}`
      : lowNormal != null
        ? `≥ ${lowNormal}`
        : hiNormal != null
          ? `≤ ${hiNormal}`
          : '—';
  const flag = rangeFlag(observation);

  return (
    <tr>
      <th scope="row">{name}</th>
      <td>
        {valueModifier ?? ''}
        {typeof value === 'object' ? value?.display : value}{' '}
        {flag ? <strong>{flag === 'low' ? t('low', 'Low') : t('high', 'High')}</strong> : null}
      </td>
      <td>{concept.units || '—'}</td>
      <td>{range}</td>
      <td>{formatReportDate(obsDatetime) || '—'}</td>
    </tr>
  );
}

export default LabResultsReport;
