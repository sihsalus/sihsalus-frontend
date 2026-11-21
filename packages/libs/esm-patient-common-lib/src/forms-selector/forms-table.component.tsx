import {
  DataTable,
  Link,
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
import { useTranslation } from 'react-i18next';

import styles from './forms-table.scss';
import { type Form } from './types';

interface FormsTableProps {
  tableHeaders: Array<{
    header: string;
    key: string;
  }>;
  tableRows: Array<{
    id: string;
    lastCompleted?: string;
    formName: string;
    formUuid: string;
    encounterUuid?: string;
    form: Form;
  }>;
  isTablet: boolean;
  handleSearch: (search: string) => void;
  searchTerm?: string;
  handleFormOpen?: (form: Form, encounterUuid: string) => void;
}

const FormsTable = ({
  tableHeaders,
  tableRows,
  isTablet,
  handleSearch,
  searchTerm,
  handleFormOpen,
}: FormsTableProps): JSX.Element => {
  const { t } = useTranslation();
  const searchLabel = t('searchForms', 'Buscar formularios');
  return (
    <DataTable rows={tableRows} headers={tableHeaders} size={isTablet ? 'lg' : 'sm'} useZebraStyles>
      {({ rows, headers, getTableProps, getHeaderProps, getRowProps }) => (
        <>
          <TableContainer className={styles.tableContainer}>
            <div className={styles.toolbarWrapper}>
              <TableToolbar className={styles.tableToolbar}>
                <TableToolbarContent>
                  <TableToolbarSearch
                    persistent
                    expanded
                    labelText={searchLabel}
                    closeButtonLabelText={t('clearFormSearch', 'Borrar búsqueda')}
                    defaultValue={searchTerm}
                    onChange={(_, value) => handleSearch(value ?? '')}
                    placeholder={searchLabel}
                    size="sm"
                  />
                </TableToolbarContent>
              </TableToolbar>
            </div>
            {rows.length > 0 ? (
              <Table {...getTableProps()} aria-label={t('availableForms', 'Formularios disponibles')} className={styles.table}>
                <TableHead>
                  <TableRow>
                    {headers.map((header) => {
                      const { key, ...headerProps } = getHeaderProps({ header });

                      return (
                        <TableHeader key={key ?? header.key} {...headerProps}>
                          {header.header}
                        </TableHeader>
                      );
                    })}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((row) => {
                    const { key, ...rowProps } = getRowProps({ row });
                    const formRow = tableRows.find((tableRow) => tableRow.id === row.id);

                    return (
                      <TableRow key={key ?? row.id} {...rowProps}>
                        <TableCell key={row.cells[0].id}>
                          <Link
                            as="button"
                            type="button"
                            onClick={() => {
                              if (formRow) {
                                handleFormOpen?.(formRow.form, formRow.encounterUuid ?? '');
                              }
                            }}
                            className={styles.formName}
                          >
                            {formRow?.formName}
                          </Link>
                        </TableCell>
                        <TableCell className={styles.editCell}>
                          {row.cells[1].value ?? t('noFormRecord', 'Sin registro')}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            ) : (
              <p className={styles.emptyContainer} role="status">
                {t('noMatchingForms', 'Ningún formulario coincide con la búsqueda.')}
              </p>
            )}
          </TableContainer>
        </>
      )}
    </DataTable>
  );
};

export default FormsTable;
