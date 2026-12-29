import {
  getCoreTranslation,
  getUserFacingErrorMessage,
  showSnackbar,
  useConfig,
  useSession,
} from '@openmrs/esm-framework';
import {
  ChoiceField,
  FormButton,
  FormLayout,
  FormLoader,
  type FormNotice,
  InlineNotice,
  parseDecimal,
  SelectField,
  TextField,
} from '@openmrs/esm-patient-common-lib';
import React, { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type PaymentMethod, usePaymentMethods } from '../billable-services/billable-service.resource';
import { type Bill, canBePaid, fetchBill, payBill, roundToCents } from '../billing.resource';
import { type BillingConfig } from '../config-schema';
import { getCurrencySymbol, useAmountFormat } from '../helpers';
import { SisNotice } from '../sis-notice.component';
import styles from './charge-panel.scss';

/** More of them would leave the button out of sight. */
const methodsInSight = 5;

interface PaymentValues {
  method: string;
  received: string;
}

/** The payment methods that the prices of a bill are for. A price that is the same for all of them says nothing. */
const getMethodsOfPrices = ({ lines }: Bill) => [
  ...new Set(lines.map(({ priceName }) => priceName).filter((priceName) => priceName)),
];

function getProposedMethod(bill: Bill, methods: Array<PaymentMethod>) {
  const names = getMethodsOfPrices(bill);
  const proposed =
    methods.length === 1 ? methods : methods.filter(({ name }) => names.length === 1 && name === names[0]);
  return proposed[0]?.uuid ?? '';
}

interface PaymentFormProps {
  bill: Bill;
  methods: Array<PaymentMethod>;
  notice: FormNotice | null;
  onSubmit: (method: string, received: number) => Promise<void>;
}

const PaymentForm: React.FC<PaymentFormProps> = ({ bill, methods, notice, onSubmit }) => {
  const { t } = useTranslation();
  const formatAmount = useAmountFormat();
  const { defaultCurrency } = useConfig<BillingConfig>();
  const {
    control,
    formState: { isSubmitting },
    handleSubmit,
  } = useForm<PaymentValues>({
    defaultValues: { method: getProposedMethod(bill, methods), received: bill.due.toFixed(2) },
  });
  const [method, typed] = useWatch({ control, name: ['method', 'received'] });
  const received = parseDecimal(typed) ?? 0;
  const charged = Math.min(received, bill.due);
  const change = roundToCents(received - charged);
  const rest = roundToCents(bill.due - charged);

  const methodsOfPrices = getMethodsOfPrices(bill);
  const chosen = methods.find(({ uuid }) => uuid === method);
  const isOtherMethod = chosen && methodsOfPrices.length > 0 && methodsOfPrices.some((name) => name !== chosen.name);
  const methodField = {
    control,
    helperText: isOtherMethod
      ? t('priceOfOtherMethod', 'The prices of this bill are for {{methods}}.', {
          interpolation: { escapeValue: false },
          methods: methodsOfPrices.join(', '),
        })
      : undefined,
    label: t('paymentMethod', 'Payment method'),
    name: 'method' as const,
    options: methods.map(({ name, uuid }) => ({ label: name, value: uuid })),
    rules: { required: getCoreTranslation('required') },
  };

  return (
    <FormLayout
      buttons={
        <FormButton disabled={isSubmitting} isWorking={isSubmitting} type="submit">
          {charged
            ? t('chargeAmount', 'Charge {{amount}}', {
                amount: formatAmount(charged),
                interpolation: { escapeValue: false },
              })
            : t('charge', 'Charge')}
        </FormButton>
      }
      notice={notice}
      onSubmit={handleSubmit((values) => onSubmit(values.method, parseDecimal(values.received)))}
    >
      {methods.length > methodsInSight ? <SelectField {...methodField} /> : <ChoiceField {...methodField} />}
      <TextField
        control={control}
        inputMode="decimal"
        label={t('amountReceived', 'Amount received ({{currency}})', {
          currency: getCurrencySymbol(defaultCurrency),
          interpolation: { escapeValue: false },
        })}
        name="received"
        rules={{
          validate: (text: string) =>
            parseDecimal(text) > 0 || t('invalidPrice', 'Enter an amount above zero, such as 12.50'),
        }}
      />
      {received && (change || rest) ? (
        <p className={styles.difference}>
          {change ? t('change', 'Change') : t('willRemain', 'Will remain to be paid')}
          <output>{formatAmount(change || rest)}</output>
        </p>
      ) : null}
    </FormLayout>
  );
};

interface ChargePanelProps {
  bill: Bill;
  /** The panel may go away with the last payment, and the focus with it. */
  onCharged: () => void;
  refresh: () => void;
}

/** Records what the patient pays of a bill. */
export const ChargePanel: React.FC<ChargePanelProps> = ({ bill, onCharged, refresh }) => {
  const { t } = useTranslation();
  const titleId = useId();
  const formatAmount = useAmountFormat();
  const session = useSession();
  const { data: methods, error } = usePaymentMethods();
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const isChargeable = canBePaid(bill);

  const charge = async (method: string, received: number) => {
    setNotice(null);
    try {
      // Somebody may have charged it from another computer, and nobody can take a payment back from here.
      const current = await fetchBill(bill.uuid);
      if (!canBePaid(current) || current.due !== bill.due) {
        setNotice({
          reason: t('billChangedHelp', 'Check what is due now before charging it.'),
          title: t('billChanged', 'Somebody changed this bill, and nothing was charged'),
        });
      } else {
        await payBill(bill.uuid, { due: bill.due, method, received });
        const change = roundToCents(received - bill.due);
        showSnackbar({
          kind: 'success',
          subtitle: change > 0 ? `${t('change', 'Change')}: ${formatAmount(change)}` : undefined,
          title: t('paymentRecorded', 'Payment recorded'),
        });
        onCharged();
      }
    } catch (failure) {
      // The answer may be lost when the payment was already recorded.
      setNotice({
        reason: getUserFacingErrorMessage(
          failure,
          t('paymentNotConfirmedHelp', 'Check whether it is among the payments of the bill before trying again.'),
        ),
        title: t('paymentNotConfirmed', 'The payment could not be confirmed'),
      });
    }
    refresh();
  };

  let content: React.ReactNode = null;
  if (!isChargeable) {
    // Without anything to charge, only what somebody has not read yet stays here.
    content = notice ? <InlineNotice kind="error" subtitle={notice.reason} title={notice.title} /> : null;
  } else if (!session?.currentProvider?.uuid) {
    content = (
      <InlineNotice
        subtitle={t('providerMissingHelp', 'Ask a system administrator to register you as a provider.')}
        title={t('providerMissing', 'Your user is not registered as staff, so it cannot charge')}
      />
    );
  } else if (methods && !methods.length) {
    content = <InlineNotice title={t('noPaymentMethods', 'No payment methods have been added yet.')} />;
  } else {
    content = (
      <FormLoader error={methods ? undefined : error} isLoading={!methods}>
        {/* What was typed is for what was due. */}
        {methods ? (
          <PaymentForm bill={bill} key={bill.due} methods={methods} notice={notice} onSubmit={charge} />
        ) : null}
      </FormLoader>
    );
  }

  return content ? (
    <section aria-labelledby={titleId} className={styles.panel}>
      <div className={styles.heading}>
        <h3 id={titleId}>{t('chargeBill', 'Charge the bill')}</h3>
        {isChargeable ? (
          <p>{t('chargeHelp', 'Check the amount: a payment cannot be corrected here once it is recorded.')}</p>
        ) : null}
        {isChargeable && bill.visitUuid ? <SisNotice visitUuid={bill.visitUuid} /> : null}
      </div>
      {content}
    </section>
  ) : null;
};
