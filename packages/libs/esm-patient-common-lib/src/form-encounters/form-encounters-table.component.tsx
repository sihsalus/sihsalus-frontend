import {
  Button,
  DataTable,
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
import { Edit, TrashCan } from '@carbon/react/icons';
import { getCoreTranslation, isDesktop, useLayoutType } from '@openmrs/esm-framework';
import React from 'react';

import { EncounterAnswers } from './encounter-answers.component';
import styles from './form-encounters.scss';

export interface FormEncounterRow {
  id: string;
  date: string;
  title: string;
  professional: string;
  visitType: string;
}

interface FormEncountersTableProps {
  canEdit: boolean;
  rows: Array<FormEncounterRow>;
  onEdit: (encounterUuid: string) => void;
  onDelete: (encounterUuid: string) => void;
  title: string;
}

// On a phone the professional goes under the form, and the rest is read in the visit.
const columnStyles: Record<string, string> = { date: styles.noWrap, professional: styles.wide, visitType: styles.wide };

export const FormEncountersTable: React.FC<FormEncountersTableProps> = ({ canEdit, onDelete, onEdit, rows, title }) => {
  const size = isDesktop(useLayoutType()) ? 'sm' : 'lg';

  const headers = [
    { key: 'date', header: getCoreTranslation('date') },
    { key: 'title', header: getCoreTranslation('form') },
    { key: 'professional', header: getCoreTranslation('professional') },
    { key: 'visitType', header: getCoreTranslation('visitType') },
  ];

  return (
    <DataTable headers={headers} rows={rows} size={size}>
      {({ rows, headers, getHeaderProps, getRowProps, getExpandedRowProps, getTableProps }) => (
        <TableContainer>
          <Table {...getTableProps()} aria-label={title}>
            <TableHead>
              <TableRow>
                <TableExpandHeader aria-label={getCoreTranslation('details')} />
                {headers.map((header) => {
                  const { key, ...headerProps } = getHeaderProps({ header });
                  return (
                    <TableHeader key={key} {...headerProps} className={columnStyles[header.key]}>
                      {header.header}
                    </TableHeader>
                  );
                })}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row) => {
                const [date, formTitle, professional] = row.cells.map(({ value }) => value);
                return (
                  <React.Fragment key={row.id}>
                    <TableExpandRow
                      {...getRowProps({ row })}
                      aria-label={getCoreTranslation('detailsOf', undefined, {
                        name: `${formTitle}, ${date}`,
                        interpolation: { escapeValue: false },
                      })}
                    >
                      {row.cells.map((cell) => (
                        <TableCell className={columnStyles[cell.info.header]} key={cell.id}>
                          {cell.value}
                          {cell.info.header === 'title' ? <p className={styles.narrow}>{professional}</p> : null}
                        </TableCell>
                      ))}
                    </TableExpandRow>
                    <TableExpandedRow colSpan={headers.length + 1} {...getExpandedRowProps({ row })}>
                      {row.isExpanded ? (
                        <div className={styles.details}>
                          <EncounterAnswers encounterUuid={row.id} />
                          {canEdit ? (
                            <div className={styles.actions}>
                              <Button kind="tertiary" onClick={() => onEdit(row.id)} renderIcon={Edit} size={size}>
                                {getCoreTranslation('edit')}
                              </Button>
                              <Button
                                kind="danger--ghost"
                                onClick={() => onDelete(row.id)}
                                renderIcon={TrashCan}
                                size={size}
                              >
                                {getCoreTranslation('delete')}
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </TableExpandedRow>
                  </React.Fragment>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </DataTable>
  );
};
