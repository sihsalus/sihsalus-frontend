import { getPatientName, useConfig, useSession } from '@openmrs/esm-framework';
import { ClinicalReport, type ClinicalReportProps, ReportDetails } from '@openmrs/esm-patient-common-lib';
import { forwardRef } from 'react';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from '../config-schema';
import { useOrderColumns } from '../hooks/useOrderColumns';
import { useOrderNotes } from '../hooks/useOrderNotes';
import type { OrderRow } from '../hooks/useOrderRows';
import styles from './orders-report.scss';

const genders = { male: 'M', female: 'F', other: 'O', unknown: 'U' };

/** The shared sheet reads the patient as OpenMRS sends it, and the chart has it in FHIR. */
const toReportPatient = (patient: fhir.Patient): ClinicalReportProps['patient'] => ({
  identifiers: patient.identifier?.map(({ type, use, value }) => ({
    identifier: value,
    identifierType: { display: type?.text, uuid: type?.coding?.[0]?.code },
    preferred: use === 'official',
  })),
  person: { birthdate: patient.birthDate, display: getPatientName(patient), gender: genders[patient.gender] },
});

interface OrdersReportProps {
  patient: fhir.Patient;
  rows: Array<OrderRow>;
  title: string;
  /** Every order of the patient, also those that the filters left out. */
  total: number;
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
const OrdersReport = forwardRef<HTMLDivElement, OrdersReportProps>(({ patient, rows, title, total }, ref) => {
  const { t } = useTranslation();
  const session = useSession();
  const { medicalRecordIdentifierTypeUuid } = useConfig<ConfigObject>();
  const columns = useOrderColumns({ noToday: true });
  const getNotes = useOrderNotes();

  return (
    <ClinicalReport
      facilityName={session?.sessionLocation?.display}
      issuedOn={new Date().toISOString()}
      medicalRecordTypeUuid={medicalRecordIdentifierTypeUuid}
      patient={toReportPatient(patient)}
      ref={ref}
      title={title}
    >
      <ReportDetails
        items={[
          {
            term: t('ordersInTheList', 'Orders in this list'),
            value:
              rows.length === total
                ? t('ordersCount', '{{count}} orders', { count: total })
                : t('matchingOrdersCount', '{{shown}} of {{count}} orders', { count: total, shown: rows.length }),
          },
          { term: t('printedBy', 'Printed by'), value: session?.user?.person?.display ?? session?.user?.display },
        ]}
      />
      <table className={styles.orders}>
        <thead>
          <tr>
            {columns.map(({ header, key }) => (
              <th key={key} scope="col">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.order.uuid}>
              {columns.map(({ key, render }, index) => (
                <td key={key}>
                  {render(row)}
                  {index === 0 &&
                    getNotes(row.order).map(({ label, value }) => <small key={label}>{`${label}: ${value}`}</small>)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </ClinicalReport>
  );
});

export default OrdersReport;
