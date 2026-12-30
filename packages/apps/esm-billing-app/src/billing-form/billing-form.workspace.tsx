import {
  getCoreTranslation,
  getPatientName,
  getUserFacingErrorMessage,
  navigate,
  PatientBannerPatientIdentifiers,
  showSnackbar,
  usePatient,
  useSession,
  useVisit,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import {
  FormButton,
  FormLayout,
  type FormNotice,
  FormPanel,
  FormSection,
  InlineNotice,
  SaveButtons,
  SelectField,
  withCurrent,
} from '@openmrs/esm-patient-common-lib';
import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type CashPoint, useBillableServices, useCashPoints } from '../billable-services/billable-service.resource';
import { type Bill, canBePaid, createBill, summarize, updateBill, useBill, usePatientBills } from '../billing.resource';
import { useAmountFormat } from '../helpers';
import { SisNotice } from '../sis-notice.component';
import { type BillableService } from '../types';
import styles from './billing-form.scss';
import { type BillFormValues, getChosenPrice, getPrices, LinesField } from './lines-field.component';

export interface BillingFormProps {
  /** The bill to change. Without it, the form makes a new one. */
  billUuid?: string;
  /** Whether to go on in the page of the new bill, where it can be charged. */
  opensBill?: boolean;
  patientUuid: string;
  /** The visit in which the services were given. Without it, the server takes the active one. */
  visitUuid?: string;
}

const cashPointKey = 'sihsalus:billing:cash-point';

/** Each computer usually charges in the same place. */
function getUsualCashPoint(cashPoints: Array<CashPoint>) {
  const lastUuid = localStorage.getItem(cashPointKey);
  const usual = cashPoints.length === 1 ? cashPoints[0] : cashPoints.find(({ uuid }) => uuid === lastUuid);
  return usual?.uuid ?? '';
}

/** The lines of a bill can only change in how many times they are charged. */
const getSavedLines = (bill?: Bill): BillFormValues['lines'] =>
  (bill?.lines ?? []).map(({ name, price, priceName, quantity, uuid }) => ({
    name,
    prices: [{ amount: price, method: priceName, uuid: '' }],
    priceUuid: '',
    quantity: String(quantity),
    savedUuid: uuid,
    serviceUuid: '',
  }));

interface BillEditorProps {
  bill?: Bill;
  cashPoints: Array<CashPoint>;
  onCancel: () => void;
  onDirtyChange: (isDirty: boolean) => void;
  onSaved: (billUuid: string) => void;
  patientUuid: string;
  services: Array<BillableService>;
  visitUuid?: string;
}

const BillEditor: React.FC<BillEditorProps> = ({
  bill,
  cashPoints,
  onCancel,
  onDirtyChange,
  onSaved,
  patientUuid,
  services,
  visitUuid,
}) => {
  const { t } = useTranslation();
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const form = useForm<BillFormValues>({
    defaultValues: {
      cashPoint: bill?.cashPoint?.uuid ?? getUsualCashPoint(cashPoints),
      lines: getSavedLines(bill),
    },
  });
  const {
    control,
    formState: { isDirty, isSubmitting },
    handleSubmit,
  } = form;
  const cashPointOptions = withCurrent(
    cashPoints.map(({ name, uuid }) => ({ label: name, value: uuid })),
    bill?.cashPoint?.name,
    bill?.cashPoint?.uuid,
  );

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  const send = async ({ cashPoint, lines }: BillFormValues) => {
    const newLines = lines
      .filter(({ savedUuid }) => !savedUuid)
      .map((line) => {
        const { amount, method } = getChosenPrice(line);
        return { price: amount, priceName: method, quantity: Number(line.quantity), service: line.serviceUuid };
      });
    if (!bill) {
      return createBill({
        cashPoint,
        lines: newLines,
        patient: patientUuid,
        ...(visitUuid ? { visit: visitUuid } : {}),
      });
    }
    const savedQuantities = new Map(bill.lines.map(({ quantity, uuid }) => [uuid, quantity]));
    const quantities = new Map(
      lines
        .filter(({ quantity, savedUuid }) => savedUuid && savedQuantities.get(savedUuid) !== Number(quantity))
        .map(({ quantity, savedUuid }): [string, number] => [savedUuid, Number(quantity)]),
    );
    await updateBill(bill.uuid, { cashPoint, lines: newLines, quantities });
    return bill.uuid;
  };

  const save = async (values: BillFormValues) => {
    if (!values.lines.length) {
      return;
    }
    setNotice(null);
    let billUuid = '';
    try {
      billUuid = await send(values);
    } catch (refusal) {
      setNotice({
        reason: getUserFacingErrorMessage(refusal, getCoreTranslation('tryAgain')),
        title: t('billNotSaved', 'The bill could not be saved'),
      });
      return;
    }
    localStorage.setItem(cashPointKey, values.cashPoint);
    showSnackbar({ kind: 'success', title: t('billSaved', 'Bill saved') });
    onSaved(billUuid);
  };

  return (
    <FormLayout
      buttons={
        <SaveButtons
          isSaving={isSubmitting}
          onCancel={onCancel}
          saveName={bill ? undefined : t('createBill', 'Create bill')}
        />
      }
      notice={notice}
      onSubmit={handleSubmit(save)}
    >
      <FormSection title={t('services', 'Services')}>
        <LinesField form={form} services={services} />
      </FormSection>
      {cashPointOptions.length > 1 ? (
        <SelectField
          control={control}
          label={t('cashPoint', 'Cash point')}
          name="cashPoint"
          options={cashPointOptions}
          rules={{ required: getCoreTranslation('required') }}
        />
      ) : null}
    </FormLayout>
  );
};

/** Whose bill it is, because the panel may be far from any other data of the patient. */
const PatientHeading: React.FC<{ patientUuid: string }> = ({ patientUuid }) => {
  const { patient } = usePatient(patientUuid);

  return patient ? (
    <div className={styles.patient}>
      <p>{getPatientName(patient)}</p>
      <PatientBannerPatientIdentifiers identifiers={patient.identifier ?? []} showIdentifierLabel />
    </div>
  ) : null;
};

/** Makes a bill for a patient, or changes the services of one that nobody has paid yet. */
const BillingForm: React.FC<Workspace2DefinitionProps<BillingFormProps>> = ({ closeWorkspace, workspaceProps }) => {
  const { t } = useTranslation();
  const formatAmount = useAmountFormat();
  const { billUuid, opensBill, patientUuid, visitUuid } = workspaceProps;
  const session = useSession();
  const { activeVisit } = useVisit(patientUuid);
  const { data: services, error: servicesFailure } = useBillableServices();
  const { data: cashPoints, error: cashPointsFailure } = useCashPoints();
  const { data: bill, error: billFailure, refresh: refreshBill } = useBill(billUuid);
  const { data: bills, refresh: refreshBills } = usePatientBills(patientUuid);
  const billsDue = billUuid ? [] : (bills ?? []).filter(canBePaid);
  const paidVisit = billUuid ? bill?.visitUuid : (visitUuid ?? activeVisit?.uuid);

  const finish = (savedUuid: string) => {
    refreshBill();
    refreshBills();
    closeWorkspace({ closeWindow: true, discardUnsavedChanges: true });
    if (opensBill) {
      navigate({ to: `${globalThis.getOpenmrsSpaBase()}home/billing/patient/${patientUuid}/${savedUuid}` });
    }
  };

  let obstacle: FormNotice | null = null;
  if (!billUuid && !session?.currentProvider?.uuid) {
    obstacle = {
      reason: t('providerMissingHelp', 'Ask a system administrator to register you as a provider.'),
      title: t('providerMissing', 'Your user is not registered as staff, so it cannot charge'),
    };
  } else if (cashPoints && !cashPoints.length) {
    obstacle = {
      reason: t('noCashPointsHelp', 'Every bill needs one. They are added in Billable services.'),
      title: t('noCashPoints', 'No cash points have been added yet.'),
    };
  } else if (!billUuid && services && !services.some((service) => getPrices(service).length)) {
    obstacle = {
      reason: t('noServicesWithPriceHelp', 'The prices are set in Billable services.'),
      title: t('noServicesWithPrice', 'No service has a price yet'),
    };
  }

  return (
    <FormPanel
      closeWorkspace={closeWorkspace}
      error={servicesFailure ?? cashPointsFailure ?? billFailure}
      isGone={bill?.state === 'removed'}
      isLoading={!services || !cashPoints || Boolean(billUuid && !bill)}
      title={billUuid ? t('editBill', 'Edit bill') : t('newBill', 'New bill')}
    >
      {(onDirtyChange) => (
        <div className={styles.panel}>
          <div className={styles.heading}>
            <PatientHeading patientUuid={patientUuid} />
            {paidVisit ? <SisNotice visitUuid={paidVisit} /> : null}
            {billsDue.length ? (
              <InlineNotice
                kind="info"
                subtitle={summarize(billsDue.map(({ due, number }) => `${number} (${formatAmount(due)})`))}
                title={t('otherBillsDue', 'This patient already has bills to be paid')}
              />
            ) : null}
          </div>
          {obstacle ? (
            <FormLayout
              buttons={
                <FormButton kind="secondary" onClick={() => closeWorkspace()}>
                  {getCoreTranslation('close')}
                </FormButton>
              }
            >
              <InlineNotice subtitle={obstacle.reason} title={obstacle.title} />
            </FormLayout>
          ) : (
            <BillEditor
              bill={bill}
              cashPoints={cashPoints}
              onCancel={() => closeWorkspace()}
              onDirtyChange={onDirtyChange}
              onSaved={finish}
              patientUuid={patientUuid}
              services={services}
              visitUuid={visitUuid}
            />
          )}
        </div>
      )}
    </FormPanel>
  );
};

export default BillingForm;
