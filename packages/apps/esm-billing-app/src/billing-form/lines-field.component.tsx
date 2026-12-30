import { IconButton } from '@carbon/react';
import { TrashCan } from '@carbon/react/icons';
import { getCoreTranslation, isDesktop, useLayoutType } from '@openmrs/esm-framework';
import {
  matchesSearch,
  type PickerOption,
  SearchPicker,
  SelectField,
  TextField,
} from '@openmrs/esm-patient-common-lib';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { type UseFormReturn, useFieldArray, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { sortByName } from '../billable-services/billable-service.resource';
import { roundToCents } from '../billing.resource';
import { useAmountFormat } from '../helpers';
import { type BillableService } from '../types';
import styles from './billing-form.scss';

interface LinePrice {
  amount: number;
  /** The payment method that it is for, when the service costs something else with another one. */
  method: string;
  uuid: string;
}

interface LineValues {
  name: string;
  /** What it can be charged at. */
  prices: Array<LinePrice>;
  priceUuid: string;
  quantity: string;
  /** The line of the bill, when it was already there. */
  savedUuid: string;
  serviceUuid: string;
}

export interface BillFormValues {
  cashPoint: string;
  lines: Array<LineValues>;
}

/**
 * What a service can be charged at, in the order of the methods: the server mixes them each time, and the first one is
 * the price that is proposed. A disabled service, or one without a price, cannot be charged.
 */
export function getPrices({ servicePrices, serviceStatus }: BillableService): Array<LinePrice> {
  if (serviceStatus !== 'ENABLED') {
    return [];
  }
  const prices = sortByName(
    servicePrices
      .map(({ name, paymentMode, price, uuid }) => ({
        amount: Number(price),
        method: paymentMode?.name ?? name ?? '',
        uuid,
      }))
      .filter(({ amount }) => amount > 0),
    ({ method }) => method,
  );
  const costsTheSame = prices.every(({ amount }) => amount === prices[0].amount);
  return costsTheSame ? prices.slice(0, 1).map((price) => ({ ...price, method: '' })) : prices;
}

export const getChosenPrice = ({ prices, priceUuid }: LineValues) => prices.find(({ uuid }) => uuid === priceUuid);

/** How many times a line is charged: none, while what is typed is not a whole number. */
const readQuantity = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text) : 0);

const getAmount = (line: LineValues) => roundToCents(getChosenPrice(line).amount * readQuantity(line.quantity));

interface LinesFieldProps {
  form: UseFormReturn<BillFormValues>;
  services: Array<BillableService>;
}

/** The services of a bill, each one with how many times it is charged. */
export const LinesField: React.FC<LinesFieldProps> = ({ form, services }) => {
  const { t } = useTranslation();
  const formatAmount = useAmountFormat();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const {
    control,
    formState: { isSubmitted },
    getValues,
    setValue,
  } = form;
  const { append, fields, remove } = useFieldArray({ control, name: 'lines' });
  const lines = useWatch({ control, name: 'lines' });
  const searchRef = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState('');
  const [changes, setChanges] = useState(0);

  // After each change the search is empty and ready for the next service.
  useEffect(() => {
    if (changes) {
      searchRef.current?.focus();
    }
  }, [changes]);

  const chargeable = useMemo(
    () => services.map((service) => ({ prices: getPrices(service), service })).filter(({ prices }) => prices.length),
    [services],
  );
  const options = chargeable
    .filter(({ service }) => matchesSearch(`${service.name} ${service.shortName ?? ''}`, typed))
    .map(({ prices, service }) => ({
      detail: prices.map(({ amount, method }) => [formatAmount(amount), method].filter(Boolean).join(' ')).join(' · '),
      name: service.name,
      uuid: service.uuid,
    }));

  const addService = (option: PickerOption | null) => {
    const { prices, service } = chargeable.find(({ service: { uuid } }) => uuid === option?.uuid) ?? {};
    if (!service) {
      return;
    }
    const current = getValues('lines');
    const index = current.findIndex(({ serviceUuid }) => serviceUuid === service.uuid);
    if (index < 0) {
      // The patient usually pays everything in the same way.
      const methods = current.map((line) => getChosenPrice(line).method).filter(Boolean);
      const usual = prices.find(({ method }) => method && method === methods[methods.length - 1]) ?? prices[0];
      append(
        {
          name: service.name,
          prices,
          priceUuid: usual.uuid,
          quantity: '1',
          savedUuid: '',
          serviceUuid: service.uuid,
        },
        { shouldFocus: false },
      );
    } else {
      setValue(`lines.${index}.quantity`, String(readQuantity(current[index].quantity) + 1), { shouldDirty: true });
    }
    setTyped('');
    setChanges((times) => times + 1);
  };

  const checkQuantity = (text: string) => {
    if (!text.trim()) {
      return getCoreTranslation('required');
    }
    return readQuantity(text) > 0 || t('invalidQuantity', 'Whole numbers only: 1, 2, 3…');
  };

  return (
    <>
      <SearchPicker
        invalidText={isSubmitted && !fields.length ? t('noServicesChosen', 'Add at least one service') : undefined}
        key={changes}
        label={t('addServiceToBill', 'Add a service')}
        onChange={addService}
        onSearch={setTyped}
        options={options}
        ref={searchRef}
        value={null}
        warnText={typed && !options.length ? t('serviceNotFound', 'No service with a price has that name.') : undefined}
      />
      {fields.length ? (
        <>
          <ul className={styles.lines}>
            {fields.map(({ id, name, prices, savedUuid }, index) => {
              const line = lines[index];
              return line ? (
                <li className={styles.line} key={id}>
                  <div className={styles.lineHeading}>
                    <p>{name}</p>
                    <p className={styles.amount}>{formatAmount(getAmount(line))}</p>
                  </div>
                  <div className={styles.lineFields}>
                    <TextField
                      control={control}
                      inputMode="numeric"
                      label={t('quantity', 'Quantity')}
                      maxLength={4}
                      name={`lines.${index}.quantity`}
                      rules={{ validate: checkQuantity }}
                    />
                    {prices.length > 1 ? (
                      <div className={styles.price}>
                        <SelectField
                          control={control}
                          emptyText={null}
                          label={t('price', 'Price')}
                          name={`lines.${index}.priceUuid`}
                          options={prices.map(({ amount, method, uuid }) => ({
                            label: `${formatAmount(amount)} · ${method}`,
                            value: uuid,
                          }))}
                        />
                      </div>
                    ) : (
                      <p className={styles.linePrice}>
                        {t('priceEach', '{{price}} each', {
                          interpolation: { escapeValue: false },
                          price: formatAmount(prices[0].amount),
                        })}
                      </p>
                    )}
                    {savedUuid ? null : (
                      <div className={styles.lineButton}>
                        <IconButton
                          align="left"
                          kind="ghost"
                          label={t('removeLine', 'Remove {{name}}', { interpolation: { escapeValue: false }, name })}
                          onClick={() => {
                            remove(index);
                            setChanges((times) => times + 1);
                          }}
                          size={size}
                        >
                          <TrashCan />
                        </IconButton>
                      </div>
                    )}
                  </div>
                </li>
              ) : null;
            })}
          </ul>
          <p className={styles.total}>
            {t('total', 'Total')}
            <output className={styles.amount}>
              {formatAmount(roundToCents(lines.reduce((total, line) => total + getAmount(line), 0)))}
            </output>
          </p>
        </>
      ) : null}
    </>
  );
};
