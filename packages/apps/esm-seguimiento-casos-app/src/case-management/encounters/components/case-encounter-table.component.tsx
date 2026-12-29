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
import { isDesktop, useLayoutType, userHasAccess, useSession } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { caseMonitoringEditPrivilege } from '../../../utils/constants';
import styles from '../case-encounters.scss';
import EncounterObservations from './encounter-observations/encounter-observations.component';

export interface CaseEncounterRow {
  id: string;
  date: string;
  title: string;
  professional: string;
  visitType: string;
}

interface CaseEncounterTableProps {
  rows: Array<CaseEncounterRow>;
  onEdit: (encounterUuid: string) => void;
  onDelete: (encounterUuid: string) => void;
}

const CaseEncounterTable: React.FC<CaseEncounterTableProps> = ({ onDelete, onEdit, rows }) => {
  const { t } = useTranslation();
  const size = isDesktop(useLayoutType()) ? 'sm' : 'lg';
  const session = useSession();
  const canEdit = userHasAccess(caseMonitoringEditPrivilege, session?.user);

  const headers = [
    { key: 'date', header: t('date', 'Date') },
    { key: 'title', header: t('formName', 'Form') },
    { key: 'professional', header: t('professional', 'Professional') },
    { key: 'visitType', header: t('visitType', 'Visit type') },
  ];

  return (
    <DataTable headers={headers} rows={rows} size={size}>
      {({ rows, headers, getHeaderProps, getRowProps, getExpandedRowProps, getTableProps }) => (
        <TableContainer>
          <Table {...getTableProps()} aria-label={t('caseEncounters', 'Case follow-up encounters')}>
            <TableHead>
              <TableRow>
                <TableExpandHeader aria-label={t('details', 'Details')} />
                {headers.map((header) => (
                  <TableHeader key={header.key} {...getHeaderProps({ header })}>
                    {header.header}
                  </TableHeader>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row) => {
                const [date, title] = row.cells.map(({ value }) => value);
                return (
                  <React.Fragment key={row.id}>
                    <TableExpandRow
                      {...getRowProps({ row })}
                      aria-label={t('detailsOf', 'Details of {{title}}, {{date}}', {
                        date,
                        title,
                        interpolation: { escapeValue: false },
                      })}
                    >
                      {row.cells.map((cell) => (
                        <TableCell className={cell.info.header === 'date' ? styles.noWrap : undefined} key={cell.id}>
                          {cell.value}
                        </TableCell>
                      ))}
                    </TableExpandRow>
                    <TableExpandedRow colSpan={headers.length + 1} {...getExpandedRowProps({ row })}>
                      {row.isExpanded ? (
                        <div className={styles.details}>
                          <EncounterObservations encounterUuid={row.id} />
                          {canEdit ? (
                            <div className={styles.actions}>
                              <Button kind="tertiary" onClick={() => onEdit(row.id)} renderIcon={Edit} size={size}>
                                {t('edit', 'Edit')}
                              </Button>
                              <Button
                                kind="danger--ghost"
                                onClick={() => onDelete(row.id)}
                                renderIcon={TrashCan}
                                size={size}
                              >
                                {t('delete', 'Delete')}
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

export default CaseEncounterTable;
