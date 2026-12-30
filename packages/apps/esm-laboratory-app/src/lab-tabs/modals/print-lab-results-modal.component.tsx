import { Button, InlineLoading, InlineNotification, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import { useConfig, userHasAccess, useSession } from '@openmrs/esm-framework';
import { useProviderSignatureDetails } from '@openmrs/esm-patient-common-lib';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReactToPrint } from 'react-to-print';
import useSWR from 'swr';
import type { Config } from '../../config-schema';
import { laboratoryPrivilege } from '../../constants';
import { fetchLabOrderResults, getResultPatientUuid } from '../../laboratory-results.resource';
import type { LabResultModalProps } from './edit-lab-results-modal.component';
import styles from './lab-result-actions.scss';
import LabResultsReport from './lab-results-report.component';

export default function PrintLabResultsModal({ orders, closeModal }: LabResultModalProps) {
  const { t } = useTranslation();
  const session = useSession();
  const { patientIdIdentifierTypeUuid, professionalRegistrationProviderAttributeTypeUuid } = useConfig<Config>();
  const canView = userHasAccess(laboratoryPrivilege, session?.user);
  const patientUuid = getResultPatientUuid(orders);
  const eligible = canView && patientUuid && orders.every((order) => order.fulfillerStatus === 'COMPLETED');
  const { data, error, isLoading, isValidating, mutate } = useSWR(
    eligible
      ? [
          'laboratory-print-results',
          orders.map((order) => [order.uuid, order.patient.uuid, order.encounter.uuid, order.concept.uuid]),
        ]
      : null,
    () => fetchLabOrderResults(orders),
    { revalidateOnMount: true, revalidateOnFocus: false, shouldRetryOnError: false },
  );
  const { providerSignatureDetails, isLoading: isLoadingProfessional } = useProviderSignatureDetails(
    eligible ? session?.currentProvider?.uuid : undefined,
    professionalRegistrationProviderAttributeTypeUuid,
  );
  const contentRef = useRef<HTMLDivElement>(null);
  const [printError, setPrintError] = useState(false);
  const [printing, setPrinting] = useState(false);
  const print = useReactToPrint({
    contentRef,
    documentTitle: t('labResultsReport', 'Laboratory results'),
    suppressErrors: true,
    onAfterPrint: () => setPrinting(false),
    onPrintError: () => {
      setPrinting(false);
      setPrintError(true);
    },
  });
  const isReading = isLoading || isValidating || isLoadingProfessional;
  const ready = Boolean(eligible && !error && !isReading && data?.length);

  return (
    <>
      <ModalHeader closeModal={closeModal} title={t('printLabResults', 'Print lab results')} />
      <ModalBody className={styles.body}>
        {!eligible && (
          <InlineNotification
            kind="error"
            hideCloseButton
            title={t(
              'labResultSelectionUnavailable',
              'These results cannot be opened. Refresh the list and check your access.',
            )}
          />
        )}
        {eligible && isReading && <InlineLoading description={t('loadingSavedLabResults', 'Loading saved results')} />}
        {eligible && error && (
          <>
            <InlineNotification
              kind="error"
              hideCloseButton
              title={t(
                'labResultsPrintLoadFailed',
                'Could not load all selected results. No report is available to print.',
              )}
            />
            <Button kind="tertiary" disabled={isValidating} onClick={() => void mutate()}>
              {t('retry', 'Retry')}
            </Button>
          </>
        )}
        {ready && (
          <div ref={contentRef} className={styles.report}>
            <LabResultsReport
              facilityName={session?.sessionLocation?.display}
              medicalRecordTypeUuid={patientIdIdentifierTypeUuid}
              professional={providerSignatureDetails}
              results={data}
            />
          </div>
        )}
        {printError && (
          <InlineNotification
            kind="error"
            hideCloseButton
            title={t('labPrintFailed', 'Could not print the report. Try again.')}
          />
        )}
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={closeModal}>
          {t('cancel', 'Cancel')}
        </Button>
        <Button
          disabled={!ready || printing}
          onClick={() => {
            if (ready) {
              setPrinting(true);
              setPrintError(false);
              print();
            }
          }}
        >
          {t('print', 'Print')}
        </Button>
      </ModalFooter>
    </>
  );
}
