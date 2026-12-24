import { InlineLoading, Search, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@carbon/react';
import { formatDate, formatDatetime, parseDate, TablePagination, usePagination } from '@openmrs/esm-framework';
import dayjs from 'dayjs';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type StockOperationDTO } from '../core/api/types/stockOperation/StockOperationDTO';
import { type StockOperationItemDTO } from '../core/api/types/stockOperation/StockOperationItemDTO';
import { RowFact, RowFacts, RowNote } from '../core/components/list-page/list-page.component';
import { matchesSearch } from '../core/components/list-page/list-page.resource';
import { formatQuantity } from '../core/utils/format-quantity';
import { translateStockOperationStatus } from '../core/utils/translationUtils';
import { useOptionNames, useStockOperationTypes } from '../stock-lookups/stock-lookups.resource';
import StockoperationActions from './stock-operation-actions.component';
import styles from './stock-operation-details.scss';
import StockOperationLinks from './stock-operation-links.component';

const itemsPerPage = 10;

/** Who moved the operation from one status to the next, and when. */
const StockOperationHistory: React.FC<{ operation: StockOperationDTO }> = ({ operation }) => {
  const { t } = useTranslation();
  const steps = [
    {
      date: operation.dateCreated,
      name: t('started', 'Started'),
      person: [operation.creatorFamilyName, operation.creatorGivenName],
    },
    {
      date: operation.submittedDate,
      name: translateStockOperationStatus(t, 'SUBMITTED'),
      person: [operation.submittedByFamilyName, operation.submittedByGivenName],
    },
    {
      date: operation.dispatchedDate,
      name: translateStockOperationStatus(t, 'DISPATCHED'),
      person: [operation.dispatchedByFamilyName, operation.dispatchedByGivenName],
    },
    {
      date: operation.returnedDate,
      name: translateStockOperationStatus(t, 'RETURNED'),
      person: [operation.returnedByFamilyName, operation.returnedByGivenName],
      reason: operation.returnReason,
    },
    {
      date: operation.completedDate,
      name: translateStockOperationStatus(t, 'COMPLETED'),
      person: [operation.completedByFamilyName, operation.completedByGivenName],
    },
    {
      date: operation.status === 'CANCELLED' ? operation.cancelledDate : null,
      name: translateStockOperationStatus(t, 'CANCELLED'),
      person: [operation.cancelledByFamilyName, operation.cancelledByGivenName],
      reason: operation.cancelReason,
    },
    {
      date: operation.status === 'REJECTED' ? operation.rejectedDate : null,
      name: translateStockOperationStatus(t, 'REJECTED'),
      person: [operation.rejectedByFamilyName, operation.rejectedByGivenName],
      reason: operation.rejectionReason,
    },
  ];

  return steps
    .filter(({ date }) => date)
    .map(({ date, name, person, reason }) => (
      <RowFact key={name} name={name}>
        <p>{formatDatetime(parseDate(String(date)))}</p>
        <p>{person.filter(Boolean).join(' ')}</p>
        {reason ? <p>{reason}</p> : null}
      </RowFact>
    ));
};

/** Who answers for the operation. */
const StockOperationResponsible: React.FC<{ operation: StockOperationDTO }> = ({ operation }) => {
  const { t } = useTranslation();
  const name =
    [operation.responsiblePersonFamilyName, operation.responsiblePersonGivenName].filter(Boolean).join(' ') ||
    operation.responsiblePersonOther;

  return name ? <RowFact name={t('responsiblePerson', 'Responsible Person')}>{name}</RowFact> : null;
};

/** Why it was made: a disposal or an adjustment always has a reason. */
const StockOperationReason: React.FC<{ operation: StockOperationDTO }> = ({ operation }) => {
  const { t } = useTranslation();
  const getOptionName = useOptionNames();

  return (
    <>
      {operation.reasonName ? (
        <RowFact name={t('reason', 'Reason')}>{getOptionName(operation.reasonName)}</RowFact>
      ) : null}
      {operation.remarks ? <RowFact name={t('remarks', 'Remarks')}>{operation.remarks}</RowFact> : null}
    </>
  );
};

const StockOperationItems: React.FC<{ items: Array<StockOperationItemDTO> }> = ({ items }) => {
  const { t } = useTranslation();
  const getOptionName = useOptionNames();
  const [search, setSearch] = useState('');
  const found = items.filter(({ batchNo, stockItemName, commonName }) =>
    matchesSearch([stockItemName, commonName, batchNo], search),
  );
  const { currentPage, goTo, results } = usePagination(found, itemsPerPage);

  const getBatch = ({ batchNo, expiration }: StockOperationItemDTO) => {
    const parts: Array<string> = [];
    if (batchNo) {
      parts.push(t('batchName', 'Batch {{batch}}', { batch: batchNo, interpolation: { escapeValue: false } }));
    }
    if (expiration) {
      const date = formatDate(parseDate(String(expiration)), { noToday: true, time: false });
      parts.push(
        dayjs(expiration).isAfter(dayjs())
          ? t('expiresOn', 'Expires on {{date}}', { date })
          : t('expiredOn', 'Expired on {{date}}', { date }),
      );
    }
    return parts.join(' · ');
  };

  return (
    <div>
      {items.length > itemsPerPage ? (
        <Search
          closeButtonLabelText={t('clearSearch', 'Clear search input')}
          labelText={t('searchInOperation', 'Search in this operation')}
          onChange={(event) => {
            setSearch(event.target.value);
            goTo(1);
          }}
          placeholder={t('searchInOperation', 'Search in this operation')}
          size="md"
          value={search}
        />
      ) : null}
      <Table aria-label={t('stockItems', 'Stock items')} className={styles.items} size="md">
        <TableHead>
          <TableRow>
            <TableHeader>{t('item', 'Item')}</TableHeader>
            <TableHeader>{t('quantity', 'Quantity')}</TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {results.map((item) => (
            <TableRow key={item.uuid}>
              <TableCell>
                {item.stockItemName || item.commonName}
                <RowNote>{getBatch(item)}</RowNote>
              </TableCell>
              <TableCell>
                {typeof item.quantity === 'number'
                  ? formatQuantity(item.quantity, getOptionName(item.stockItemPackagingUOMName))
                  : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {found.length > itemsPerPage ? (
        <TablePagination
          onChange={({ page }) => goTo(page)}
          page={currentPage}
          pageSize={itemsPerPage}
          pageSizes={[itemsPerPage]}
          size="md"
          totalItems={found.length}
        />
      ) : null}
    </div>
  );
};

/** What happened with an operation, what it moves and what can be done with it. */
const StockOperationDetails: React.FC<{ operation: StockOperationDTO }> = ({ operation }) => {
  const { t } = useTranslation();
  const { isLoading, types } = useStockOperationTypes();
  const operationType = types.results?.find(({ uuid }) => uuid === operation.operationTypeUuid);

  return (
    <div className={styles.details}>
      <RowFacts>
        <StockOperationReason operation={operation} />
        <StockOperationResponsible operation={operation} />
        <StockOperationHistory operation={operation} />
        <StockOperationLinks stockOperation={operation} />
      </RowFacts>
      <StockOperationItems items={operation.stockOperationItems ?? []} />
      {isLoading ? <InlineLoading description={t('loading', 'Loading')} /> : null}
      {operationType ? <StockoperationActions stockOperation={operation} stockOperationType={operationType} /> : null}
    </div>
  );
};

export default StockOperationDetails;
