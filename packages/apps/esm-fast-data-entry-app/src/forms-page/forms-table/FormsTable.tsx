import {
  DataTable,
  type DataTableHeader,
  DataTableSkeleton,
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
} from '@carbon/react';
import { ErrorState, TablePagination } from '@openmrs/esm-framework';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import EmptyState from '../../empty-state/EmptyState';
import styles from './styles.scss';

const pageSizes = [20, 50, 100];

interface FormsTableHeader {
  key: string;
  header: string;
  isSortable?: boolean;
}

const FormsTable = ({ rows, error, isLoading, activeForms, activeGroupForms }) => {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(pageSizes[0]);

  const tableHeaders = useMemo(
    () => [
      {
        key: 'display',
        header: t('formName', 'Form Name'),
        isSortable: true,
      },
      {
        key: 'actions',
        header: t('actions', 'Actions'),
      },
    ],
    [t],
  );

  const augmentedRows = rows?.map((row) => ({
    ...row,
    actions: (
      <div className={styles.actions}>
        <Link to={`form/${row.uuid}`}>
          {activeForms.includes(row.uuid) ? t('resumeSession', 'Resume Session') : t('fillForm', 'Fill Form')}
        </Link>
        {!row.disableGroupSession && (
          <Link to={`groupform/${row.uuid}`}>
            {activeGroupForms.includes(row.uuid)
              ? t('resumeGroupSession', 'Resume Group Session')
              : t('startGroupSession', 'Start Group Session')}
          </Link>
        )}
      </div>
    ),
  }));

  if (isLoading) return <DataTableSkeleton />;
  if (error) {
    return <ErrorState headerTitle={t('errorLoadingData', 'Error Loading Data')} error={error} />;
  }
  if (augmentedRows.length === 0) {
    return (
      <EmptyState
        headerTitle={t('noFormsFound', 'No Forms To Show')}
        displayText={t(
          'noFormsFoundMessage',
          'There are no forms here, or your account has no permission to use them.',
        )}
      />
    );
  }
  return (
    <DataTable rows={augmentedRows} headers={tableHeaders}>
      {({ rows, headers, getTableProps, getHeaderProps, getRowProps, onInputChange }) => {
        return (
          <TableContainer className={styles.table}>
            <TableToolbar>
              <TableToolbarContent>
                <TableToolbarSearch
                  labelText={t('searchForms', 'Search forms')}
                  onChange={(event) => {
                    setPage(1);
                    onInputChange(event);
                  }}
                  persistent
                  placeholder={t('searchForms', 'Search forms')}
                />
              </TableToolbarContent>
            </TableToolbar>
            <Table {...getTableProps()}>
              <TableHead>
                <TableRow>
                  {headers.map((header: DataTableHeader & FormsTableHeader) => (
                    <TableHeader
                      key={header.key}
                      {...getHeaderProps({
                        header,
                        isSortable: header.isSortable,
                      })}
                    >
                      {header.header}
                    </TableHeader>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.slice((page - 1) * pageSize, page * pageSize).map((row) => (
                  <TableRow key={row.id} {...getRowProps({ row })}>
                    {row.cells.map((cell) => (
                      <TableCell key={cell.id}>{cell.value}</TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {rows.length === 0 && (
              <p className={styles.nothingFound}>{t('noFormMatches', 'No form matches the search.')}</p>
            )}
            {rows.length > pageSizes[0] && (
              <TablePagination
                onChange={(next) => {
                  setPage(next.pageSize === pageSize ? next.page : 1);
                  setPageSize(next.pageSize);
                }}
                page={page}
                pageSize={pageSize}
                pageSizes={pageSizes}
                totalItems={rows.length}
              />
            )}
          </TableContainer>
        );
      }}
    </DataTable>
  );
};

export default FormsTable;
export { FormsTable };
