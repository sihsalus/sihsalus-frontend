import { Button, InlineLoading, InlineNotification, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import { useConfig, useSession } from '@openmrs/esm-framework';
import {
  ClinicalReport,
  formatReportDate,
  ReportDetails,
  usePersonSignatureDetails,
} from '@openmrs/esm-patient-common-lib';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReactToPrint } from 'react-to-print';
import type { ImagingConfig } from '../config-schema';
import { getRequester } from './exam-orders-table.component';
import type { ImagingOrder } from './imaging-orders.resource';
import { useImagingReport } from './imaging-report.resource';
import styles from './imaging-service.scss';
import ReportReadError from './report-read-error.component';

interface ImagingReportModalProps {
  closeModal: () => void;
  order: ImagingOrder;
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
const ImagingReportModal: React.FC<ImagingReportModalProps> = ({ closeModal, order }) => {
  const { t } = useTranslation();
  const session = useSession();
  const { medicalRecordIdentifierTypeUuid, professionalRegistrationProviderAttributeTypeUuid } =
    useConfig<ImagingConfig>();
  const { data: report, isLoading, mutate } = useImagingReport(order);
  const { providerSignatureDetails: author, isLoading: isLoadingAuthor } = usePersonSignatureDetails(
    report?.author,
    professionalRegistrationProviderAttributeTypeUuid,
  );
  const contentRef = useRef<HTMLDivElement>(null);
  const [hasPrintFailed, setHasPrintFailed] = useState(false);
  const title = t('imagingReport', 'Imaging report');
  const print = useReactToPrint({
    contentRef,
    documentTitle: `${title} ${order.orderNumber ?? ''}`.trim(),
    suppressErrors: true,
    onPrintError: () => setHasPrintFailed(true),
  });
  const isReading = isLoading || isLoadingAuthor;
  const { findings, diagnosis } = report?.observations ?? {};
  const hasReport = Boolean(findings || diagnosis);

  return (
    <>
      <ModalHeader closeModal={closeModal} title={title} />
      <ModalBody className={styles.reportBody}>
        {isReading ? (
          <InlineLoading description={t('loadingReport', 'Loading report...')} />
        ) : !report ? (
          <ReportReadError onRetry={() => void mutate()} />
        ) : !hasReport ? (
          <p>{t('examWithoutReport', 'This exam has no report.')}</p>
        ) : (
          <ClinicalReport
            facilityName={session?.sessionLocation?.display}
            issuedOn={report.writtenOn}
            medicalRecordTypeUuid={medicalRecordIdentifierTypeUuid}
            patient={order.patient}
            professional={author}
            ref={contentRef}
            title={title}
          >
            <ReportDetails
              items={[
                { term: t('exam', 'Exam'), value: order.concept.display },
                { term: t('reportNumber', 'Report no.'), value: order.orderNumber },
                { term: t('reportedBy', 'Reported by'), value: author.name },
                { term: t('requestingPhysician', 'Requested by'), value: getRequester(order) },
                { term: t('service', 'Service'), value: order.encounter.location?.display },
                { term: t('requestedOn', 'Requested on'), value: formatReportDate(order.dateActivated) },
                { term: t('presumptiveDiagnosis', 'Presumptive diagnosis'), value: order.orderReasonNonCoded },
              ]}
            />
            <section>
              <h3>{t('findings', 'Findings')}</h3>
              <p className={styles.text}>{findings?.value}</p>
            </section>
            <section>
              <h3>{t('diagnosis', 'Diagnosis')}</h3>
              <p className={styles.text}>{diagnosis?.value}</p>
            </section>
          </ClinicalReport>
        )}
        {hasPrintFailed && (
          <InlineNotification
            hideCloseButton
            kind="error"
            lowContrast
            title={t('printFailed', 'The report could not be printed. Try again.')}
          />
        )}
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={closeModal}>
          {t('close', 'Close')}
        </Button>
        <Button
          disabled={isReading || !hasReport}
          onClick={() => {
            setHasPrintFailed(false);
            print();
          }}
        >
          {t('print', 'Print')}
        </Button>
      </ModalFooter>
    </>
  );
};

export default ImagingReportModal;
