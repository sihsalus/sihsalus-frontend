import { MenuButton, MenuItem, Tag, type TagProps } from '@carbon/react';
import { formatDate, isDesktop, parseDate, useConfig, useDebounce, useLayoutType } from '@openmrs/esm-framework';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import dayjs from 'dayjs';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type ConfigObject } from '../config-schema';
import { stockManagementOperationsEditPrivilege } from '../constants';
import { ResourceRepresentation } from '../core/api/api';
import { type StockOperationDTO } from '../core/api/types/stockOperation/StockOperationDTO';
import {
  pendingStockOperationStatuses,
  type StockOperationStatus,
  StockOperationStatusCompleted,
  StockOperationStatusTypes,
} from '../core/api/types/stockOperation/StockOperationStatus';
import { OperationType, type StockOperationType } from '../core/api/types/stockOperation/StockOperationType';
import { ListDateFilter } from '../core/components/list-page/list-date-filter.component';
import { ListFilter } from '../core/components/list-page/list-filter.component';
import { ListPage, RowNote } from '../core/components/list-page/list-page.component';
import { useServerList } from '../core/components/list-page/list-page.resource';
import { StockNotice, StockScopeNotice } from '../core/components/stock-notice/stock-notice.component';
import { translateStockOperationStatus, translateStockOperationType } from '../core/utils/translationUtils';
import { useConcept, useStockOperationTypes } from '../stock-lookups/stock-lookups.resource';
import { getOperationPlaces, launchStockoperationAddOrEditWorkSpace } from './stock-operation.utils';
import StockOperationDetails from './stock-operation-details.component';
import StockOperationNumber from './stock-operation-number.component';
import { type StockOperationFilter } from './stock-operations.resource';
import useFilteredOperationTypesByRoles from './stock-operations-forms/hooks/useFilteredOperationTypesByRoles';

const anyOperation = { days: null as [Date, Date] | null, sourceType: '', status: '', type: '' };
const pendingStatuses = pendingStockOperationStatuses.join(',');

const getStatusColor = (status: StockOperationStatus): TagProps<'div'>['type'] => {
  if (pendingStockOperationStatuses.includes(status)) {
    return 'blue';
  }
  return status === StockOperationStatusCompleted ? 'green' : 'gray';
};

/** Starts an operation of any of the types that the person may register. A stock issue starts from its requisition. */
const NewOperationMenu: React.FC<{ types: Array<StockOperationType> }> = ({ types }) => {
  const { t } = useTranslation();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const options = types
    .filter(({ operationType }) => operationType !== OperationType.STOCK_ISSUE_OPERATION_TYPE)
    .map((type) => ({ name: translateStockOperationType(t, type.name), type }))
    .sort((first, second) => first.name.localeCompare(second.name));

  return options.length ? (
    <MenuButton label={t('newOperation', 'New operation')} menuAlignment="bottom-end" size={size}>
      {options.map(({ name, type }) => (
        <MenuItem key={type.uuid} label={name} onClick={() => launchStockoperationAddOrEditWorkSpace(t, type)} />
      ))}
    </MenuButton>
  ) : null;
};

const StockOperations: React.FC = () => {
  const { t } = useTranslation();
  const { stockSourceTypeUUID } = useConfig<ConfigObject>();
  const [search, setSearch] = useState('');
  // The summary links to the operations that still wait for somebody.
  const [filters, setFilters] = useState(() => ({
    ...anyOperation,
    status: new URLSearchParams(globalThis.location.search).get('status') === 'pending' ? pendingStatuses : '',
  }));
  const { days, sourceType, status, type } = filters;
  const changeFilters = (changes: Partial<typeof anyOperation>) =>
    setFilters((current) => ({ ...current, ...changes }));

  const q = useDebounce(search.trim());
  const operations = useServerList<StockOperationDTO, StockOperationFilter>('stockoperation', {
    operationDateMax: days && dayjs(days[1]).endOf('day').toISOString(),
    operationDateMin: days && dayjs(days[0]).startOf('day').toISOString(),
    operationTypeUuid: type,
    q,
    sourceTypeUuid: sourceType,
    status,
    v: ResourceRepresentation.Full,
  });
  const { types } = useStockOperationTypes();
  const { items: sourceTypes } = useConcept(stockSourceTypeUUID);
  const { error: allowedTypesError, operationTypes: allowedTypes } = useFilteredOperationTypesByRoles();

  return (
    <ListPage
      {...operations}
      actions={
        <RequirePrivilege hideUnauthorized privilege={stockManagementOperationsEditPrivilege}>
          <NewOperationMenu types={allowedTypes} />
        </RequirePrivilege>
      }
      columns={[
        {
          header: t('operation', 'Operation'),
          key: 'operation',
          text: 'short',
          render: ({ operationNumber, operationTypeName, permission, uuid }) => (
            <>
              <StockOperationNumber isReadOnly={!permission?.canEdit} number={operationNumber} uuid={uuid} />
              <RowNote>{translateStockOperationType(t, operationTypeName)}</RowNote>
            </>
          ),
        },
        {
          header: t('date', 'Date'),
          key: 'date',
          text: 'short',
          render: ({ operationDate }) =>
            operationDate ? formatDate(parseDate(String(operationDate)), { noToday: true, time: false }) : null,
        },
        {
          header: t('stockItems', 'Stock items'),
          key: 'items',
          text: 'long',
          render: ({ stockOperationItems: [firstItem, ...otherItems] = [] }) =>
            firstItem ? (
              <>
                {firstItem.commonName || firstItem.stockItemName}
                {otherItems.length ? (
                  <RowNote>{t('moreItems', 'and {{count}} more', { count: otherItems.length })}</RowNote>
                ) : null}
              </>
            ) : null,
        },
        {
          header: t('stockPlace', 'Place'),
          key: 'place',
          text: 'long',
          render: (operation) => getOperationPlaces(t, operation),
        },
        {
          header: t('status', 'Status'),
          key: 'status',
          text: 'short',
          render: (operation) => (
            <Tag size="md" type={getStatusColor(operation.status)}>
              {translateStockOperationStatus(t, operation.status)}
            </Tag>
          ),
        },
      ]}
      details={{
        getName: ({ operationNumber }) => operationNumber ?? '',
        render: (operation) => <StockOperationDetails operation={operation} />,
      }}
      emptyText={t('noOperationsToDisplay', 'No stock operations to display')}
      filters={
        <>
          <ListDateFilter
            label={t('operationDate', 'Operation date')}
            onChange={(chosenDays) => changeFilters({ days: chosenDays })}
          />
          <ListFilter
            label={t('operationType', 'Operation type')}
            onChange={(value) => changeFilters({ type: value })}
            options={(types.results ?? []).map(({ name, uuid }) => ({
              label: translateStockOperationType(t, name),
              value: uuid,
            }))}
            value={type}
          />
          <ListFilter
            label={t('status', 'Status')}
            onChange={(value) => changeFilters({ status: value })}
            options={[
              { label: t('pendingOperations', 'Pending operations'), value: pendingStatuses },
              ...StockOperationStatusTypes.map((value) => ({ label: translateStockOperationStatus(t, value), value })),
            ]}
            value={status}
          />
          {sourceTypes.answers?.length ? (
            <ListFilter
              label={t('sourceType', 'Source type')}
              onChange={(value) => changeFilters({ sourceType: value })}
              options={sourceTypes.answers.map(({ display, uuid }) => ({ label: display, value: uuid }))}
              value={sourceType}
            />
          ) : null}
        </>
      }
      isFiltered={Boolean(q || days || sourceType || status || type)}
      notice={
        <>
          <StockScopeNotice />
          {allowedTypesError ? (
            <StockNotice
              kind="error"
              subtitle={t('newOperationUnavailable', 'You cannot register operations until this page is reloaded.')}
              title={t('stockOperationTypesError', 'Error loading stock operation types')}
            />
          ) : null}
        </>
      }
      onClear={() => {
        setSearch('');
        setFilters(anyOperation);
      }}
      search={{
        label: t('searchByNumberOrPlace', 'Search by number or place'),
        onChange: setSearch,
        value: search,
      }}
      title={t('stockOperations', 'Stock operations')}
    />
  );
};

export default StockOperations;
