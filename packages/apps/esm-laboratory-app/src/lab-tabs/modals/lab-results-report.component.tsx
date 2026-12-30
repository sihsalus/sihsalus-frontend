import { age, formatDate, getCoreTranslation, parseDate } from '@openmrs/esm-framework';
import type { ProviderSignatureDetails } from '@openmrs/esm-patient-common-lib';
import React, { Fragment, type ReactNode } from 'react';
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

interface PatientIdentifier {
  uuid: string;
  identifier: string;
  preferred?: boolean;
  voided?: boolean;
  identifierType?: { uuid: string; display: string };
}

const genders = { M: 'male', F: 'female', O: 'other', U: 'unknown' } as const;

/** Results ordered together, by the same professional, share one table. */
function groupByRequest(results: Array<LabOrderResult>) {
  const requests = new Map<string, Array<LabOrderResult>>();
  results.forEach((result) => {
    const key = `${result.order.encounter?.uuid} ${result.order.orderer?.uuid}`;
    requests.set(key, [...(requests.get(key) ?? []), result]);
  });
  return [...requests.entries()];
}

/** The data that the Peruvian health record standard (NTS 139, 13.2) asks of a laboratory report. */
const LabResultsReport: React.FC<LabResultsReportProps> = ({
  facilityName,
  medicalRecordTypeUuid,
  professional,
  results,
}) => {
  const { t } = useTranslation();
  const { patient } = results[0].order;
  const { person } = patient;
  const identifiers = ((patient.identifiers ?? []) as Array<PatientIdentifier>).filter(({ voided }) => !voided);
  const medicalRecord = identifiers.find(({ identifierType }) => identifierType?.uuid === medicalRecordTypeUuid);
  const documents = identifiers.filter((identifier) => identifier !== medicalRecord);
  const identityDocument = documents.find(({ preferred }) => preferred) ?? documents[0];
  const issuedOn = results.find(({ readOn }) => readOn)?.readOn;
  const gender = genders[person?.gender as keyof typeof genders];

  return (
    <>
      <header>
        {facilityName ? <p>{facilityName}</p> : null}
        <h2>{t('labResultsReport', 'Laboratory results')}</h2>
      </header>
      <dl>
        <ReportDetail term={t('patient', 'Patient')}>{person?.display ?? patient.display}</ReportDetail>
        <ReportDetail term={t('medicalRecordNumber', 'Medical record no.')}>{medicalRecord?.identifier}</ReportDetail>
        {identityDocument ? (
          <ReportDetail term={identityDocument.identifierType?.display}>{identityDocument.identifier}</ReportDetail>
        ) : null}
        <ReportDetail term={t('age', 'Age')}>{person?.birthdate ? age(person.birthdate) : null}</ReportDetail>
        <ReportDetail term={t('sex', 'Sex')}>{gender ? getCoreTranslation(gender) : person?.gender}</ReportDetail>
        <ReportDetail term={t('issuedOn', 'Issued on')}>
          {issuedOn ? formatDateTime(new Date(issuedOn)) : null}
        </ReportDetail>
      </dl>

      {groupByRequest(results).map(([key, request]) => {
        const { dateActivated, encounter, orderer } = request[0].order;
        return (
          <section key={key}>
            <dl>
              <ReportDetail term={t('requestedBy', 'Requested by')}>
                {orderer?.person?.display ?? orderer?.display}
              </ReportDetail>
              <ReportDetail term={t('service', 'Service')}>{encounter?.location?.display}</ReportDetail>
              <ReportDetail term={t('requestedOn', 'Requested on')}>
                {dateActivated ? formatDateTime(parseDate(dateActivated)) : null}
              </ReportDetail>
            </dl>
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
      <p>{t('labReportUnitsSource', 'Units come from the test catalog.')}</p>

      <footer>
        {professional?.professionalRegistration ? (
          <>
            <strong>{professional.name}</strong>
            <span>
              {t('professionalRegistration', 'Registration no.')} {professional.professionalRegistration}
            </span>
            <span>{t('signatureAndSeal', 'Signature and seal')}</span>
          </>
        ) : (
          <span>{t('signatureSealAndRegistration', 'Name, signature, seal and registration no.')}</span>
        )}
      </footer>
    </>
  );
};

function formatDateTime(date: Date) {
  return formatDate(date, { time: true, noToday: true });
}

function ReportDetail({ children, term }: { children: ReactNode; term: ReactNode }) {
  return (
    <div>
      <dt>{term}</dt>
      <dd>{children || '—'}</dd>
    </div>
  );
}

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
      <td>{obsDatetime ? formatDateTime(parseDate(obsDatetime)) : '—'}</td>
    </tr>
  );
}

export default LabResultsReport;
