import {
  Button,
  DataTable,
  DataTableSkeleton,
  Layer,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  TableToolbar,
  TableToolbarContent,
  TableToolbarSearch,
  Tag,
  Tile,
} from '@carbon/react';
import { Filter, OverflowMenuVertical } from '@carbon/react/icons';
import { ExtensionSlot, formatDatetime, launchWorkspace, parseDate, usePagination } from '@openmrs/esm-framework';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { getGender } from '../helpers/functions';
import { type FilterTypes } from '../types';

import { filterQueueRows, patientNameCell, queueCellContent } from './queue-table-search';
import styles from './queue-linelist-base-table.scss';

interface QueuePatientTableProps {
  title: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  patientData: Array<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  headers: Array<any>;
  serviceType: string;
  isLoading: boolean;
  toggleFilter?: (filterMode: FilterTypes) => void;
}

function formatQueueStart(value?: string | null) {
  // parseDate(undefined) would show the viewer's current time as the queue start.
  if (!value) return '--';
  const date = parseDate(value);
  return Number.isNaN(date.getTime()) ? '--' : formatDatetime(date, { mode: 'wide' });
}

const QueuePatientBaseTable: React.FC<QueuePatientTableProps> = ({
  title,
  patientData,
  headers,
  serviceType,
  isLoading,
}) => {
  const { t } = useTranslation();
  const { results, currentPage, goTo } = usePagination(patientData ?? [], 100);
  const searchClassName = typeof styles.search === 'string' ? styles.search : undefined;

  const pageSizes = useMemo(() => {
    const numberOfPages = Math.ceil(patientData?.length / 100);
    return [...Array(numberOfPages).keys()].map((x) => {
      return (x + 1) * 100;
    });
  }, [patientData]);

  const tableRows = useMemo(
    () =>
      results?.map((entry) => {
        return {
          id: entry.id,
          name: patientNameCell(entry.patientUuid, entry.name),
          returnDate: formatQueueStart(entry.returnDate),
          gender: getGender(entry.gender, t),
          age: entry.age,
          visitType: entry.visitType,
          phoneNumber: entry.phoneNumber,
        };
      }),
    [results, t],
  );

  if (isLoading) {
    return <DataTableSkeleton role="progressbar" />;
  }

  return (
    <div className={styles.container}>
      <ExtensionSlot name="breadcrumbs-slot" />

      <div className={styles.headerContainer}>
        <div>
          <p className={styles.title}>
            {title} {serviceType}
          </p>
          <p className={styles.subTitle}>
            {patientData?.length} · {t('lastUpdated', 'Last updated')}:{' '}
            {formatDatetime(new Date(), { mode: 'standard' })}
          </p>
        </div>

        <Button kind="ghost" size="sm" renderIcon={(props) => <OverflowMenuVertical size={16} {...props} />}>
          {t('actions', 'Actions')}
        </Button>
      </div>

      <Layer>
        <Tile className={styles.filterTile}>
          <Tag size="md" type="blue">
            {t('today', 'Today')}
          </Tag>

          <div className={styles.actionsBtn}>
            <Button
              kind="ghost"
              renderIcon={(props) => <Filter size={16} {...props} />}
              iconDescription={t('filter', 'Filter')}
              onClick={() => launchWorkspace('service-queues-linelist-filter')}
              size="sm"
            >
              {t('filter', 'Filter')}
            </Button>
          </div>
        </Tile>
      </Layer>

      <DataTable
        data-floating-menu-container
        filterRows={filterQueueRows}
        headers={headers}
        overflowMenuOnHover={false}
        rows={tableRows}
        size="md"
        useZebraStyles
      >
        {({ rows, headers, getHeaderProps, getTableProps, getRowProps, onInputChange }) => (
          <TableContainer className={styles.tableContainer}>
            <TableToolbar style={{ position: 'static', height: '3rem', overflow: 'visible', backgroundColor: 'color' }}>
              <TableToolbarContent className={styles.toolbarContent}>
                <TableToolbarSearch
                  className={searchClassName}
                  expanded
                  onChange={onInputChange}
                  placeholder={t('searchThisList', 'Search this list')}
                  size="sm"
                />
              </TableToolbarContent>
            </TableToolbar>
            <Table {...getTableProps()} className={styles.queueTable}>
              <TableHead>
                <TableRow>
                  {headers.map((header) => {
                    const { key, ...headerProps } = getHeaderProps({ header });
                    return (
                      <TableHeader key={key} {...headerProps}>
                        {header.header}
                      </TableHeader>
                    );
                  })}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row, _index) => {
                  return (
                    <React.Fragment key={row.id}>
                      {(() => {
                        const { key, ...rowProps } = getRowProps({ row });
                        return (
                          <TableRow key={key} {...rowProps}>
                            {row.cells.map((cell) => (
                              <TableCell key={cell.id}>{queueCellContent(cell.value)}</TableCell>
                            ))}
                          </TableRow>
                        );
                      })()}
                    </React.Fragment>
                  );
                })}
              </TableBody>
            </Table>
            {rows.length === 0 ? (
              <div className={styles.tileContainer}>
                <Layer>
                  <Tile className={styles.tile}>
                    <div className={styles.tileContent}>
                      <p className={styles.content}>{t('noPatientsToDisplay', 'No patients to display')}</p>
                      <p className={styles.helper}>{t('checkFilters', 'Check the filters above')}</p>
                    </div>
                  </Tile>
                </Layer>
              </div>
            ) : null}
          </TableContainer>
        )}
      </DataTable>

      <Pagination
        backwardText={t('previousPage', 'Previous page')}
        forwardText={t('nextPage', 'Next page')}
        itemRangeText={(min, max, total) => t('itemRange', '{{min}}-{{max}} of {{total}} items', { min, max, total })}
        itemsPerPageText={t('itemsPerPage', 'Items per page:')}
        page={currentPage}
        pageNumberText={t('pageNumber', 'Page Number')}
        pageRangeText={(_current, total) =>
          total === 1
            ? t('pageRangeSingular', 'of {{total}} page', { total })
            : t('pageRangePlural', 'of {{total}} pages', { total })
        }
        pageSize={100}
        pageText={(page) => t('pageText', 'page {{page}}', { page })}
        onChange={({ page }) => goTo(page)}
        pageSizes={pageSizes?.length > 0 ? pageSizes : [100]}
        totalItems={patientData?.length ?? 0}
      />
    </div>
  );
};

export default QueuePatientBaseTable;
