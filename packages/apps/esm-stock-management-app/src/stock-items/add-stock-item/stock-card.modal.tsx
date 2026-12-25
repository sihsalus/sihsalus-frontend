import { Button, ModalBody, ModalFooter, ModalHeader, Select, SelectItem, SkeletonText } from '@carbon/react';
import {
  formatDate,
  formatDatetime,
  formatTime,
  getCoreTranslation,
  getUserFacingErrorMessage,
  useSession,
} from '@openmrs/esm-framework';
import React, { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReactToPrint } from 'react-to-print';
import useSWR from 'swr';
import { type FieldOption } from '../../core/components/form-fields/form-fields.component';
import { RowFact, RowFacts } from '../../core/components/list-page/list-page.component';
import { StockNotice } from '../../core/components/stock-notice/stock-notice.component';
import { formatDay } from '../../core/utils/calendar-day';
import { formatExpiration } from '../../core/utils/expiration';
import { formatQuantity } from '../../core/utils/format-quantity';
import { getMovementName, getOtherPlace } from '../stock-item.utils';
import { fetchStockCard } from './stock-card.resource';
import styles from './stock-card.scss';

export interface StockCardModalProps {
  closeModal: () => void;
  /** The first and the last day of the card. Without them, it starts at the first movement. */
  days: [Date, Date] | null;
  itemName: string;
  itemUuid: string;
  partyUuid: string;
  places: Array<FieldOption>;
  /** The unit in which the item is counted. */
  unit: string;
}

/** What came in, what went out and what was left of an item in a place, ready to be printed. */
const StockCardModal: React.FC<StockCardModalProps> = ({
  closeModal,
  days,
  itemName,
  itemUuid,
  partyUuid: firstPartyUuid,
  places,
  unit,
}) => {
  const { t } = useTranslation();
  const session = useSession();
  const placeId = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  const [partyUuid, setPartyUuid] = useState(firstPartyUuid);
  const {
    data: card,
    error: loadFailure,
    isLoading,
    isValidating,
  } = useSWR(['stock-card', itemUuid, partyUuid, String(days)], () => fetchStockCard(itemUuid, partyUuid, days), {
    revalidateOnFocus: false,
  });
  const print = useReactToPrint({
    content: () => cardRef.current,
    documentTitle: `${t('stockCard', 'Stock card')} ${itemName}`,
    pageStyle: '@page { margin: 12mm; }',
  });

  return (
    <>
      <ModalHeader closeModal={closeModal} title={t('stockCard', 'Stock card')} />
      <ModalBody>
        {places.length > 1 ? (
          <Select
            className={styles.place}
            id={placeId}
            labelText={t('stockPlace', 'Place')}
            onChange={(event) => setPartyUuid(event.target.value)}
            value={partyUuid}
          >
            {places.map(({ label, value }) => (
              <SelectItem key={value} text={label} value={value} />
            ))}
          </Select>
        ) : null}
        {loadFailure ? (
          <StockNotice
            kind="error"
            subtitle={getUserFacingErrorMessage(loadFailure, t('tryAgain', 'Try again in a moment.'))}
            title={t('stockCardNotLoaded', 'The stock card could not be loaded')}
          />
        ) : null}
        {isLoading ? <SkeletonText lineCount={6} paragraph /> : null}
        {card ? (
          <div className={styles.card} ref={cardRef}>
            <h3>{itemName}</h3>
            <RowFacts>
              {session?.sessionLocation ? (
                <RowFact name={t('facility', 'Facility')}>{session.sessionLocation.display}</RowFact>
              ) : null}
              <RowFact name={t('stockPlace', 'Place')}>
                {places.find(({ value }) => value === partyUuid)?.label}
              </RowFact>
              <RowFact name={t('period', 'Period')}>
                {days ? days.map(formatDay).join(' – ') : t('everyMovement', 'Every movement')}
              </RowFact>
              <RowFact name={t('unit', 'Unit')}>{unit}</RowFact>
            </RowFacts>
            <div className={styles.rows}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">{t('date', 'Date')}</th>
                    <th scope="col">{t('movement', 'Movement')}</th>
                    <th scope="col">{t('batchToMove', 'Batch')}</th>
                    <th scope="col">{t('expiry', 'Expiry')}</th>
                    <th className={styles.number} scope="col">
                      {t('cardIn', 'In')}
                    </th>
                    <th className={styles.number} scope="col">
                      {t('cardOut', 'Out')}
                    </th>
                    <th className={styles.number} scope="col">
                      {t('balance', 'Balance')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th colSpan={6} scope="row">
                      {t('openingBalance', 'Opening balance')}
                    </th>
                    <td className={styles.number}>{formatQuantity(card.opening)}</td>
                  </tr>
                  {card.rows.map(({ balance, moment, movement, units }) => (
                    <tr key={movement.uuid}>
                      <td className={styles.short}>
                        {formatDate(moment, { noToday: true, time: false })}
                        <small>{formatTime(moment)}</small>
                      </td>
                      <td>
                        {getMovementName(t, movement)}{' '}
                        <span className={styles.short}>{movement.stockOperationNumber}</span>
                        <small>{getOtherPlace(t, movement)}</small>
                      </td>
                      <td className={styles.batch}>{movement.stockBatchNo}</td>
                      <td className={styles.short}>{formatExpiration(movement.expiration)}</td>
                      <td className={styles.number}>{units > 0 ? formatQuantity(units) : null}</td>
                      <td className={styles.number}>{units < 0 ? formatQuantity(-units) : null}</td>
                      <td className={styles.number}>{formatQuantity(balance)}</td>
                    </tr>
                  ))}
                  <tr>
                    <th colSpan={6} scope="row">
                      {t('closingBalance', 'Closing balance')}
                    </th>
                    <td className={styles.number}>{formatQuantity(card.closing)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p>
              {t('printedBy', 'Printed on {{date}} by {{name}}', {
                date: formatDatetime(new Date(), { noToday: true }),
                interpolation: { escapeValue: false },
                name: session?.user?.person?.display?.trim(),
              })}
            </p>
          </div>
        ) : null}
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={closeModal}>
          {getCoreTranslation('cancel')}
        </Button>
        {/* What is printed is never the card of the last time that it was opened. */}
        <Button disabled={!card || isValidating} onClick={print}>
          {getCoreTranslation('print')}
        </Button>
      </ModalFooter>
    </>
  );
};

export default StockCardModal;
