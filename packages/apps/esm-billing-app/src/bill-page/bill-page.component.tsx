import { Button, IconButton, SkeletonText } from '@carbon/react';
import { ArrowLeft, Edit, Printer, TrashCan } from '@carbon/react/icons';
import {
  ErrorState,
  ExtensionSlot,
  formatDatetime,
  getCoreTranslation,
  isDesktop,
  launchWorkspace2,
  showModal,
  showSnackbar,
  useLayoutType,
  usePatient,
} from '@openmrs/esm-framework';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
import { type AmountRow } from '../amount-table/amount-table.component';
import { BillLines, BillPayments } from '../bill-amounts/bill-amounts.component';
import { BillStateTag } from '../bill-state/bill-state.component';
import { type Bill, removeBill, removeBillLine, useBill } from '../billing.resource';
import { type BillingFormProps } from '../billing-form/billing-form.workspace';
import { billingEditPrivilege, billRemovalPrivilege } from '../constants';
import styles from './bill-page.scss';
import { ChargePanel } from './charge-panel.component';
import { PrintableBill } from './printable-bill.component';

interface BillDetailsProps {
  bill: Bill;
  refresh: () => void;
}

/** What is charged in a bill, what was already paid and, for whoever can do it, how to change and charge it. */
const BillDetails: React.FC<BillDetailsProps> = ({ bill, refresh }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const printButtonRef = useRef<HTMLButtonElement>(null);
  const documentRef = useRef<HTMLDivElement>(null);
  const [printedOn, setPrintedOn] = useState(() => new Date());
  const { cashPoint, date, isOpen, lines, number, patient, payments, state, uuid } = bill;
  const billName = t('billNumber', 'Bill {{number}}', { interpolation: { escapeValue: false }, number });

  const print = useReactToPrint({
    contentRef: documentRef,
    documentTitle: billName,
    // The document is copied right after this, when it already has to say when it was printed.
    onBeforePrint: async () => flushSync(() => setPrintedOn(new Date())),
    onPrintError: () =>
      showSnackbar({
        kind: 'error',
        subtitle: getCoreTranslation('tryAgain'),
        title: t('billNotPrinted', 'The bill could not be printed'),
      }),
  });

  const editBill = () => {
    const formProps: BillingFormProps = { billUuid: uuid, patientUuid: patient.uuid };
    launchWorkspace2('billing-desk-form-workspace', formProps);
  };

  const askToRemoveBill = () =>
    showModal('bill-removal-modal', {
      asksReason: true,
      explanation: t(
        'removeBillExplanation',
        'It will no longer be charged, nor be in the list of bills. The system keeps it with the reason.',
      ),
      onRemove: async (reason: string) => {
        await removeBill(uuid, reason);
        showSnackbar({ kind: 'success', subtitle: patient.name, title: t('billRemoved', 'Bill removed') });
        navigate('/');
      },
      title: t('removeBillNumber', 'Remove bill {{number}}?', { interpolation: { escapeValue: false }, number }),
    });

  const askToRemoveLine = (line: AmountRow) =>
    showModal('bill-removal-modal', {
      asksReason: true,
      explanation: t('removeLineExplanation', 'It will no longer be charged in this bill.'),
      onRemove: async (reason: string) => {
        await removeBillLine(line.uuid, reason);
        showSnackbar({ kind: 'success', subtitle: line.name, title: t('lineRemoved', 'Service removed') });
        refresh();
      },
      title: t('removeNamed', 'Remove {{name}}?', { interpolation: { escapeValue: false }, name: line.name }),
    });

  const renderLineAction = (line: AmountRow) => (
    <RequirePrivilege hideUnauthorized privilege={billingEditPrivilege}>
      <IconButton
        align="left"
        kind="ghost"
        label={t('removeLine', 'Remove {{name}}', { interpolation: { escapeValue: false }, name: line.name })}
        onClick={() => askToRemoveLine(line)}
        size={size}
      >
        <TrashCan />
      </IconButton>
    </RequirePrivilege>
  );

  return (
    <>
      <header className={styles.header}>
        <div className={styles.heading}>
          <div className={styles.name}>
            <h2>{billName}</h2>
            <BillStateTag state={state} />
          </div>
          <p>{[formatDatetime(date), cashPoint?.name].filter(Boolean).join(' · ')}</p>
        </div>
        {state === 'removed' ? null : (
          <div className={styles.actions}>
            <Button kind="tertiary" onClick={() => print()} ref={printButtonRef} renderIcon={Printer} size={size}>
              {getCoreTranslation('print')}
            </Button>
            {isOpen ? (
              <RequirePrivilege hideUnauthorized privilege={billingEditPrivilege}>
                <Button kind="tertiary" onClick={editBill} renderIcon={Edit} size={size}>
                  {getCoreTranslation('edit')}
                </Button>
              </RequirePrivilege>
            ) : null}
            {isOpen ? (
              <RequirePrivilege hideUnauthorized privilege={[billingEditPrivilege, billRemovalPrivilege]}>
                <Button kind="danger--ghost" onClick={askToRemoveBill} renderIcon={TrashCan} size={size}>
                  {t('removeBill', 'Remove bill')}
                </Button>
              </RequirePrivilege>
            ) : null}
          </div>
        )}
      </header>
      <div className={styles.columns}>
        <div className={styles.document}>
          {/* The last service of a bill goes away with the bill. */}
          <BillLines bill={bill} renderAction={isOpen && lines.length > 1 ? renderLineAction : undefined} />
          {payments.length ? (
            <>
              <h3>{t('payments', 'Payments')}</h3>
              <BillPayments bill={bill} />
            </>
          ) : null}
        </div>
        <RequirePrivilege hideUnauthorized privilege={billingEditPrivilege}>
          <ChargePanel bill={bill} onCharged={() => printButtonRef.current?.focus()} refresh={refresh} />
        </RequirePrivilege>
      </div>
      <div hidden>
        <PrintableBill bill={bill} printedOn={printedOn} ref={documentRef} />
      </div>
    </>
  );
};

const BillPage: React.FC = () => {
  const { t } = useTranslation();
  const { billUuid, patientUuid } = useParams();
  const { patient } = usePatient(patientUuid);
  const { data: bill, error, refresh } = useBill(billUuid);

  let content: React.ReactNode;
  if (bill) {
    content = <BillDetails bill={bill} refresh={refresh} />;
  } else if (error) {
    content = <ErrorState error={error} headerTitle={t('bill', 'Bill')} />;
  } else {
    content = (
      <div aria-label={getCoreTranslation('loading')} role="progressbar">
        <SkeletonText heading width="16rem" />
        <SkeletonText lineCount={4} paragraph />
      </div>
    );
  }

  return (
    <>
      {/* The address may have been changed by hand, and only the bill knows whose it is. */}
      {patient && patient.id === bill?.patient.uuid ? (
        <ExtensionSlot name="patient-header-slot" state={{ patient, patientUuid }} />
      ) : null}
      <div className={styles.page}>
        <Link className={styles.back} to="/">
          <ArrowLeft />
          {t('allBills', 'All bills')}
        </Link>
        {content}
      </div>
    </>
  );
};

export default BillPage;
