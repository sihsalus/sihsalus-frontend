import { Button, SkeletonText, Tag } from '@carbon/react';
import { ArrowRight, WarningAltFilled } from '@carbon/react/icons';
import { ConfigurableLink, ErrorState, formatDate, parseDate, showModal } from '@openmrs/esm-framework';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { stockManagementOperationsPrivilege } from '../constants';
import { StockNotice, StockScopeNotice } from '../core/components/stock-notice/stock-notice.component';
import { formatExpiration } from '../core/utils/expiration';
import {
  translateStockLocation,
  translateStockOperationStatus,
  translateStockOperationType,
} from '../core/utils/translationUtils';
import { getItemName } from '../stock-items/stock-item.utils';
import { getOperationPlaces } from '../stock-operations/stock-operation.utils';
import { type StockListModalProps } from './stock-list.modal';
import { StockQuantity } from './stock-quantity.component';
import {
  type BatchInPlace,
  monthsAhead,
  monthsBack,
  useDisposals,
  useExpiredStock,
  usePendingOperations,
  useStockSummary,
} from './stock-summary.resource';
import styles from './stock-summary.scss';

const rowsPerCard = 5;

const showEntireList = (list: Omit<StockListModalProps, 'closeModal'>) => {
  const closeModal = showModal('stock-list-modal', { ...list, closeModal: () => closeModal() });
};

interface SummaryCardProps {
  children: React.ReactNode;
  emptyText: string;
  error?: unknown;
  footer?: React.ReactNode;
  isEmpty?: boolean;
  isLoading: boolean;
  title: string;
  total?: number;
}

function SummaryCard({ children, emptyText, error, footer, isEmpty, isLoading, title, total }: SummaryCardProps) {
  const titleId = useId();

  if (error) {
    return <ErrorState error={error} headerTitle={title} />;
  }

  return (
    <section aria-labelledby={titleId} className={styles.card}>
      <header className={styles.cardHeader}>
        <h2 id={titleId}>{title}</h2>
        {isLoading ? null : <span className={styles.total}>{total}</span>}
      </header>
      {isLoading ? <SkeletonText lineCount={4} paragraph /> : null}
      {!isLoading && isEmpty ? <p className={styles.emptyText}>{emptyText}</p> : null}
      {!isLoading && !isEmpty ? children : null}
      {!isLoading && footer ? <div className={styles.cardFooter}>{footer}</div> : null}
    </section>
  );
}

type StockSummary = Pick<ReturnType<typeof useStockSummary>, 'error' | 'isLoading' | 'stock'>;

function ExpirationsCard({ error, isLoading, stock }: StockSummary) {
  const { t } = useTranslation();
  const { error: expiredCheck, expired = [], isLoading: isLoadingExpired } = useExpiredStock();
  const expiring = stock?.expiring ?? [];
  const batches = [...expired, ...expiring];

  const title = t('expiringInMonths', 'Expiring within {{months}} months', { months: monthsAhead });
  const getName = ({ itemUuid }: BatchInPlace) => stock?.itemNames.get(itemUuid) || t('unnamedItem', 'Unnamed item');
  const getId = ({ batchUuid, placeUuid }: BatchInPlace) => `${batchUuid}-${placeUuid}`;
  const getExpiration = (batch: BatchInPlace) =>
    expired.includes(batch)
      ? t('expiredOn', 'Expired on {{date}}', { date: formatExpiration(batch.expiration) })
      : t('expiresOn', 'Expires on {{date}}', { date: formatExpiration(batch.expiration) });

  const showEveryBatch = () =>
    showEntireList({
      title,
      headers: [
        t('item', 'Item'),
        t('batchNo', 'Batch number'),
        t('stockPlace', 'Place'),
        t('quantity', 'Quantity'),
        t('expiry', 'Expiry'),
      ],
      rows: batches.map((batch) => ({
        id: getId(batch),
        cells: [
          getName(batch),
          batch.batchNo,
          translateStockLocation(t, batch.placeName),
          <StockQuantity batch={batch} key="quantity" />,
          getExpiration(batch),
        ],
      })),
    });

  return (
    <SummaryCard
      emptyText={t('nothingExpiring', 'Nothing in stock expires within {{months}} months.', { months: monthsAhead })}
      error={error}
      footer={
        batches.length > rowsPerCard ? (
          <Button kind="ghost" onClick={showEveryBatch} size="md">
            {t('viewAllCount', 'View all ({{total}})', { total: batches.length })}
          </Button>
        ) : null
      }
      isEmpty={batches.length === 0 && !expiredCheck}
      isLoading={isLoading || (isLoadingExpired && expiring.length === 0)}
      title={title}
      total={expiring.length}
    >
      {expired.length > 0 ? (
        <p className={styles.warning}>
          <WarningAltFilled aria-hidden="true" size={16} />
          <span>{t('expiredInStock', '{{count}} expired batches are still in stock', { count: expired.length })}</span>
        </p>
      ) : null}
      {expiredCheck ? (
        <p className={styles.emptyText}>
          {t('expiredNotChecked', 'Could not check whether expired batches are still in stock.')}
        </p>
      ) : null}
      <ul className={styles.list}>
        {batches.slice(0, rowsPerCard).map((batch) => (
          <li key={getId(batch)}>
            <div className={styles.rowText}>
              <p className={styles.rowTitle}>{getName(batch)}</p>
              <p className={styles.rowDetails}>
                <span>
                  {t('batchName', 'Batch {{batch}}', {
                    batch: batch.batchNo,
                    interpolation: { escapeValue: false },
                  })}
                </span>
                <span>{translateStockLocation(t, batch.placeName)}</span>
                <StockQuantity batch={batch} />
              </p>
            </div>
            <span className={expired.includes(batch) ? styles.expired : styles.date}>{getExpiration(batch)}</span>
          </li>
        ))}
      </ul>
    </SummaryCard>
  );
}

function OutOfStockCard({ error, isLoading, stock }: StockSummary) {
  const { t } = useTranslation();
  const items = stock?.outOfStock ?? [];
  const title = t('itemsOutOfStock', 'Out of stock');
  const getType = (isDrug: boolean) => (isDrug ? t('drug', 'Drug') : t('other', 'Other'));

  const showEveryItem = () =>
    showEntireList({
      title,
      headers: [t('item', 'Item'), t('type', 'Type')],
      rows: items.map((item) => ({ id: item.uuid ?? '', cells: [getItemName(item), getType(Boolean(item.drugUuid))] })),
    });

  return (
    <SummaryCard
      emptyText={
        stock?.itemNames.size
          ? t('nothingOutOfStock', 'Every item has stock.')
          : t('noStockItemsToDisplay', 'No stock items to display')
      }
      error={error}
      footer={
        items.length > rowsPerCard ? (
          <Button kind="ghost" onClick={showEveryItem} size="md">
            {t('viewAllCount', 'View all ({{total}})', { total: items.length })}
          </Button>
        ) : null
      }
      isEmpty={items.length === 0}
      isLoading={isLoading}
      title={title}
      total={items.length}
    >
      <ul className={styles.list}>
        {items.slice(0, rowsPerCard).map((item) => (
          <li key={item.uuid}>
            <p className={styles.rowTitle}>{getItemName(item)}</p>
          </li>
        ))}
      </ul>
    </SummaryCard>
  );
}

function PendingOperationsCard() {
  const { t } = useTranslation();
  const { error, isLoading, items } = usePendingOperations(rowsPerCard);
  const operations = items.results;

  return (
    <SummaryCard
      emptyText={t('noPendingOperations', 'There are no operations waiting to be attended.')}
      error={error}
      footer={
        <RequirePrivilege hideUnauthorized privilege={stockManagementOperationsPrivilege}>
          <ConfigurableLink
            className={styles.link}
            to={`${window.getOpenmrsSpaBase()}stock-management/operations?status=pending`}
          >
            {t('viewOperations', 'View operations')}
            <ArrowRight aria-hidden="true" size={16} />
          </ConfigurableLink>
        </RequirePrivilege>
      }
      isEmpty={operations.length === 0}
      isLoading={isLoading}
      title={t('pendingOperations', 'Pending operations')}
      total={items.totalCount ?? operations.length}
    >
      <ul className={styles.list}>
        {operations.map((operation) => (
          <li key={operation.uuid}>
            <div className={styles.rowText}>
              <p className={styles.rowTitle}>
                {[translateStockOperationType(t, operation.operationTypeName), operation.operationNumber]
                  .filter(Boolean)
                  .join(' ')}
              </p>
              <p className={styles.rowDetails}>
                <span>{getOperationPlaces(t, operation)}</span>
                <span>{formatDate(parseDate(String(operation.operationDate)), { noToday: true, time: false })}</span>
              </p>
            </div>
            <Tag className={styles.status} size="md" type="cool-gray">
              {translateStockOperationStatus(t, operation.status)}
            </Tag>
          </li>
        ))}
      </ul>
    </SummaryCard>
  );
}

function DisposalsCard() {
  const { t } = useTranslation();
  const { error, isLoading, reasons, total } = useDisposals();

  return (
    <SummaryCard
      emptyText={t('noDisposals', 'Nothing was disposed of.')}
      error={error}
      isEmpty={total === 0}
      isLoading={isLoading}
      title={t('disposalsInMonths', 'Disposals in the last {{months}} months', { months: monthsBack })}
      total={total}
    >
      <ul className={styles.list}>
        {reasons.map(([reason, count]) => (
          <li key={reason}>
            <p className={styles.rowTitle}>{reason || t('withoutReason', 'No reason recorded')}</p>
            <span className={styles.count}>{count}</span>
          </li>
        ))}
      </ul>
    </SummaryCard>
  );
}

const StockSummaryPage: React.FC = () => {
  const { t } = useTranslation();
  const { hasNoPlaces, ...stockSummary } = useStockSummary();

  return (
    <div className={styles.page}>
      {hasNoPlaces ? (
        <StockNotice
          subtitle={t(
            'noStockPlacesHelp',
            'Tag a location as Main Store, Main Pharmacy or Dispensary to keep stock in it.',
          )}
          title={t('noStockPlaces', 'There are no places to keep stock')}
        />
      ) : null}
      <StockScopeNotice />
      <div className={styles.cards}>
        {hasNoPlaces ? null : (
          <>
            <ExpirationsCard {...stockSummary} />
            <OutOfStockCard {...stockSummary} />
          </>
        )}
        <PendingOperationsCard />
        <DisposalsCard />
      </div>
    </div>
  );
};

export default StockSummaryPage;
