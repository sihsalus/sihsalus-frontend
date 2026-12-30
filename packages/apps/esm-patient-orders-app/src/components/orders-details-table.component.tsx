import {
  Button,
  DataTableSkeleton,
  InlineNotification,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableExpandedRow,
  TableExpandHeader,
  TableExpandRow,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { Reset } from '@carbon/react/icons';
import {
  AddIcon,
  ExtensionSlot,
  getPatientName,
  isDesktop,
  PrinterIcon,
  showSnackbar,
  useConfig,
  useLayoutType,
  usePagination,
  usePatient,
} from '@openmrs/esm-framework';
import {
  CardHeader,
  EmptyState,
  ErrorState,
  type Order,
  PatientChartPagination,
  usePatientOrders,
} from '@openmrs/esm-patient-common-lib';
import React, { Fragment, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useReactToPrint } from 'react-to-print';

import type { ConfigObject } from '../config-schema';
import { useOrderActions } from '../hooks/useOrderActions';
import { useOrderColumns } from '../hooks/useOrderColumns';
import { useOrderRows } from '../hooks/useOrderRows';
import OrdersReport from '../print/orders-report.component';
import GeneralOrderDetails from './general-order-details.component';
import MedicationRecord from './medication-record.component';
import styles from './order-details-table.scss';
import OrderFilters, { matchesCriteria, noCriteria } from './order-filters.component';
import OrderRowMenu from './order-row-menu.component';
import TestOrder from './test-order.component';

const pageSize = 10;

interface OrderDetailsProps {
  patientUuid: string;
  showAddButton?: boolean;
  showPrintButton?: boolean;
  title: string;
}

/** Every order of a patient, the newest first, with what it asked for and where it is. */
const OrderDetailsTable: React.FC<OrderDetailsProps> = ({ patientUuid, showAddButton, showPrintButton, title }) => {
  const { t } = useTranslation();
  const onDesktop = isDesktop(useLayoutType());
  const size = onDesktop ? 'md' : 'lg';
  const { careSettingUuid } = useConfig<ConfigObject>();
  const { patient } = usePatient(patientUuid);
  const { data: orders, error } = usePatientOrders(patientUuid, careSettingUuid);
  const rows = useOrderRows(orders);
  const columns = useOrderColumns();
  const { canOrder, getMenuItems, openOrderBasket } = useOrderActions(patientUuid);

  const baseId = useId();
  const countRef = useRef<HTMLOutputElement>(null);
  const [criteria, setCriteria] = useState(noCriteria);
  const [clearings, setClearings] = useState(0);
  const [sorting, setSorting] = useState({ key: 'requested', isDescending: true });
  const [expandedUuids, setExpandedUuids] = useState<ReadonlySet<string>>(new Set());

  const { compare } = columns.find(({ key }) => key === sorting.key);
  const matchingRows = rows
    .filter((row) => matchesCriteria(row, criteria))
    .sort((a, b) => (sorting.isDescending ? compare(b, a) : compare(a, b)));
  const hasCriteria = Object.values(criteria).some(Boolean);
  const { currentPage, goTo, results } = usePagination(matchingRows, pageSize);

  const reportRef = useRef<HTMLDivElement>(null);
  const showReport = useRef<() => void>(undefined);
  const [isPrinting, setIsPrinting] = useState(false);
  useEffect(() => {
    if (isPrinting) showReport.current?.();
  }, [isPrinting]);
  const print = useReactToPrint({
    contentRef: reportRef,
    documentTitle: [title, patient && getPatientName(patient)].filter(Boolean).join(' - '),
    onBeforePrint: () =>
      new Promise((resolve) => {
        showReport.current = resolve;
        setIsPrinting(true);
      }),
    onAfterPrint: () => setIsPrinting(false),
    onPrintError: () => {
      setIsPrinting(false);
      showSnackbar({ kind: 'error', title: t('printFailed', 'The orders could not be printed. Try again.') });
    },
  });

  if (!orders) {
    return error ? (
      <ErrorState error={error} headerTitle={title} />
    ) : (
      <DataTableSkeleton columnCount={columns.length} role="progressbar" showHeader={false} showToolbar={false} />
    );
  }

  const openBasket = showAddButton && canOrder ? openOrderBasket : undefined;
  if (!orders.length) {
    return <EmptyState displayText={t('orders', 'Orders')} headerTitle={title} launchForm={openBasket} />;
  }

  // Only a computer has room for every column. Elsewhere their values go below the name of the order.
  const [nameColumn, ...otherColumns] = columns;
  const visibleColumns = onDesktop ? columns : [nameColumn];
  const count = { count: rows.length, shown: matchingRows.length };

  return (
    <div className={styles.card}>
      <CardHeader title={title}>
        <div className={styles.buttons}>
          {showPrintButton && (
            <Button
              disabled={!patient || !matchingRows.length}
              kind="ghost"
              onClick={() => print()}
              renderIcon={PrinterIcon}
              size={size}
            >
              {t('print', 'Print')}
            </Button>
          )}
          {openBasket && (
            <Button kind="ghost" onClick={openBasket} renderIcon={AddIcon} size={size}>
              {t('add', 'Add')}
            </Button>
          )}
        </div>
      </CardHeader>

      {/* Carbon keeps the last chosen option as the tooltip of a list, unless the list is created again. */}
      <OrderFilters
        criteria={criteria}
        key={clearings}
        onChange={(changes) => {
          setCriteria((current) => ({ ...current, ...changes }));
          goTo(1);
        }}
        rows={rows}
      />
      <div className={styles.summary}>
        <output ref={countRef} tabIndex={-1}>
          {hasCriteria
            ? t('matchingOrdersCount', '{{shown}} of {{count}} orders', count)
            : t('ordersCount', '{{count}} orders', count)}
        </output>
        {hasCriteria && (
          <Button
            kind="ghost"
            onClick={() => {
              setCriteria(noCriteria);
              setClearings((times) => times + 1);
              goTo(1);
              // The button disappears.
              countRef.current?.focus();
            }}
            renderIcon={Reset}
            size={size}
          >
            {t('clearFilters', 'Clear filters')}
          </Button>
        )}
      </div>

      {error && (
        <InlineNotification
          className={styles.outdated}
          hideCloseButton
          kind="warning"
          lowContrast
          title={t('listOutdated', 'The list could not be updated. It may be out of date.')}
        />
      )}

      {results.length > 0 ? (
        <TableContainer className={styles.tableContainer}>
          <Table aria-label={title} className={styles.table} overflowMenuOnHover={false} size={size}>
            <TableHead>
              <TableRow>
                <TableExpandHeader id={`${baseId}-details`}>
                  <span className="cds--visually-hidden">{t('details', 'Details')}</span>
                </TableExpandHeader>
                {visibleColumns.map(({ header, key }) => {
                  const isSortHeader = key === sorting.key;
                  return (
                    <TableHeader
                      isSortable={onDesktop}
                      isSortHeader={isSortHeader}
                      key={key}
                      onClick={() => {
                        // The newest and the first letters of the alphabet are what people look for first.
                        setSorting({ key, isDescending: isSortHeader ? !sorting.isDescending : key === 'requested' });
                        goTo(1);
                      }}
                      sortDirection={isSortHeader ? (sorting.isDescending ? 'DESC' : 'ASC') : 'NONE'}
                      translateWithId={() => t('sortByColumn', 'Sort by this column')}
                    >
                      {header}
                    </TableHeader>
                  );
                })}
                <TableHeader>
                  <span className="cds--visually-hidden">{t('options', 'Options')}</span>
                </TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {results.map((row) => {
                const { name, order, state } = row;
                const detailsId = `${baseId}-${order.uuid}`;
                const isExpanded = expandedUuids.has(order.uuid);

                return (
                  <Fragment key={order.uuid}>
                    <TableExpandRow
                      aria-controls={isExpanded ? detailsId : undefined}
                      aria-label={t('detailsOf', 'Details of {{name}}', {
                        name,
                        interpolation: { escapeValue: false },
                      })}
                      expandHeader={`${baseId}-details`}
                      isExpanded={isExpanded}
                      onExpand={() =>
                        setExpandedUuids((current) => {
                          const next = new Set(current);
                          if (!next.delete(order.uuid)) next.add(order.uuid);
                          return next;
                        })
                      }
                    >
                      {visibleColumns.map(({ key, render }) => (
                        <TableCell className={styles.cell} key={key}>
                          {render(row)}
                          {!onDesktop && (
                            <div className={styles.stackedColumns}>
                              {otherColumns.map((column) => (
                                <div key={column.key}>{column.render(row)}</div>
                              ))}
                            </div>
                          )}
                        </TableCell>
                      ))}
                      <TableCell className={styles.menuCell}>
                        {order.type in detailsByType ? (
                          <OrderRowMenu items={state.value === 'pending' ? getMenuItems(order) : []} name={name} />
                        ) : (
                          <ExtensionSlot
                            name={`${order.type}-action-menu-items-slot`}
                            state={{ className: styles.menuItem, orderItem: order, responsiveSize: size }}
                          />
                        )}
                      </TableCell>
                    </TableExpandRow>
                    {isExpanded && (
                      <TableExpandedRow colSpan={visibleColumns.length + 2} id={detailsId}>
                        <div className={styles.details}>
                          {detailsByType[order.type]?.(order) ?? (
                            <ExtensionSlot name={`${order.type}-detail-slot`} state={{ orderItem: order }} />
                          )}
                        </div>
                      </TableExpandedRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <p className={styles.empty}>{t('noMatchingOrders', 'No order matches the filters.')}</p>
      )}

      {matchingRows.length > pageSize && (
        <PatientChartPagination
          currentItems={results.length}
          onPageNumberChange={({ page }) => goTo(page)}
          pageNumber={currentPage}
          pageSize={pageSize}
          totalItems={matchingRows.length}
        />
      )}

      {isPrinting && (
        <div hidden>
          <OrdersReport patient={patient} ref={reportRef} rows={matchingRows} title={title} total={rows.length} />
        </div>
      )}
    </div>
  );
};

/** The orders of this module. Those of others bring their own details and options. */
const detailsByType: Record<string, (order: Order) => ReactNode> = {
  drugorder: (order) => <MedicationRecord medication={order} />,
  order: (order) => <GeneralOrderDetails order={order} />,
  testorder: (order) => <TestOrder testOrder={order} />,
};

export default OrderDetailsTable;
