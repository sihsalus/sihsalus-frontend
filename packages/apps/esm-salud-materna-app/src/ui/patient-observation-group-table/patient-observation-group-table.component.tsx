import {
  Button,
  DataTable,
  DataTableSkeleton,
  InlineLoading,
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
import { Add, Edit } from '@carbon/react/icons';
import { formatDate, isDesktop, useLayoutType } from '@openmrs/esm-framework';
import {
  CardHeader,
  EmptyState,
  ErrorState,
  getObservationAnswer,
  getObservationQuestion,
  useFilteredEncounter,
} from '@openmrs/esm-patient-common-lib';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useMaternalFormIdentifierLauncher } from '../../hooks/useMaternalFormLauncher';

import ObservationGroupDetails, { type ObservationGroup } from './observation-group-details.component';
import styles from './patient-observation-group-table.scss';

interface PatientObservationGroupTableProps {
  patientUuid: string;
  headerTitle: string;
  displayText: string;
  encounterType: string;
  formUuid: string;
  editPrivilege: string;
  formWorkspace?: string;
  /** Name of the action that starts another record, for what can happen again, such as a pregnancy. */
  addAnotherText?: string;
}

interface ObservationGroupTableRowData {
  id: string;
  title: JSX.Element;
  date: JSX.Element;
}

const GroupTitleCell: React.FC<{ group: ObservationGroup }> = ({ group }) => {
  const { t } = useTranslation('@sihsalus/esm-salud-materna-app');

  return (
    <div>
      <div style={{ fontWeight: 'bold' }}>{group.title}</div>
      <div style={{ fontSize: '0.875rem', color: '#6f6f6f' }}>{t('observationCount', { count: group.count })}</div>
    </div>
  );
};

const GroupDateCell: React.FC<{ group: ObservationGroup }> = ({ group }) => <div>{group.date}</div>;

const PatientObservationGroupTable: React.FC<PatientObservationGroupTableProps> = ({
  patientUuid,
  headerTitle,
  displayText,
  encounterType,
  formUuid,
  editPrivilege,
  formWorkspace,
  addAnotherText,
}) => {
  const { t } = useTranslation('@sihsalus/esm-salud-materna-app');
  const layout = useLayoutType();
  const desktopLayout = isDesktop(layout);

  const {
    prenatalEncounter: data,
    isLoading,
    error,
    mutate,
  } = useFilteredEncounter(patientUuid, encounterType, formUuid);
  const { launchForm, isLoading: isFormLoading } = useMaternalFormIdentifierLauncher(
    data?.form?.uuid || formWorkspace,
    headerTitle,
    patientUuid,
  );
  const handleLaunchForm = useCallback(() => {
    if (isLoading || error) return;
    launchForm(data?.uuid ?? '', () => void mutate());
  }, [data?.uuid, error, isLoading, launchForm, mutate]);
  const handleAddAnother = () => launchForm('', () => void mutate());

  // Transformar datos para la tabla expandible
  const observationGroups = useMemo((): ObservationGroup[] => {
    if (!data?.obs) return [];

    const toGroup = (id: string, title: string, members: typeof data.obs): ObservationGroup => {
      const rows = members.map((member, index) => ({
        id: `row-${member.uuid || index}`,
        category: { content: getObservationQuestion(member) },
        value: { content: getObservationAnswer(member) },
      }));
      return {
        id,
        title,
        date: data.encounterDatetime ? formatDate(new Date(data.encounterDatetime)) : '',
        count: rows.length,
        rows,
        encounterUuid: data.uuid,
      };
    };
    const groups = data.obs
      .filter((obs) => obs.groupMembers?.length)
      .map((obs, index) => toGroup(obs.uuid || `group-${index}`, getObservationQuestion(obs), obs.groupMembers ?? []));
    // The forms also ask questions outside any group, such as the time of admission.
    const otherAnswers = data.obs.filter((obs) => !obs.groupMembers?.length);
    return otherAnswers.length
      ? [...groups, toGroup('other-answers', t('otherAnswers', 'Other answers'), otherAnswers)]
      : groups;
  }, [data, t]);

  const columns = [
    { key: 'title', header: t('observationGroup', 'Observation group') },
    { key: 'date', header: t('observationDate', 'Date of care') },
  ];

  const rowData: ObservationGroupTableRowData[] = observationGroups.map((group) => ({
    id: group.id,
    title: <GroupTitleCell group={group} />,
    date: <GroupDateCell group={group} />,
  }));

  // Estados de carga y error
  if (isLoading && (!data?.obs || data.obs.length === 0)) {
    return <DataTableSkeleton role="progressbar" size={desktopLayout ? 'sm' : 'lg'} zebra />;
  }

  if (error) {
    return <ErrorState error={error} headerTitle={headerTitle} />;
  }

  if (!isLoading && observationGroups.length === 0) {
    return (
      <RequirePrivilege
        privilege={editPrivilege}
        fallback={<EmptyState headerTitle={headerTitle} displayText={displayText} />}
      >
        <EmptyState
          headerTitle={headerTitle}
          displayText={displayText}
          launchForm={formWorkspace && !isFormLoading ? handleLaunchForm : undefined}
        />
      </RequirePrivilege>
    );
  }

  return (
    <div className={styles.widgetCard} role="region" aria-label={headerTitle}>
      <CardHeader title={headerTitle}>
        {isLoading && <InlineLoading description={t('refreshing', 'Refreshing...')} status="active" />}
        {formWorkspace && (
          <RequirePrivilege privilege={editPrivilege} hideUnauthorized>
            <div className={styles.headerActions}>
              <Button
                kind="ghost"
                renderIcon={Edit}
                onClick={handleLaunchForm}
                disabled={isLoading || isFormLoading}
                aria-label={t('edit', 'Edit')}
              >
                {t('edit', 'Edit')}
              </Button>
              {addAnotherText ? (
                <Button
                  className={styles.addAnother}
                  kind="ghost"
                  renderIcon={Add}
                  onClick={handleAddAnother}
                  disabled={isLoading || isFormLoading}
                >
                  {addAnotherText}
                </Button>
              ) : null}
            </div>
          </RequirePrivilege>
        )}
      </CardHeader>

      <DataTable headers={columns} rows={rowData} size={desktopLayout ? 'sm' : 'lg'} useZebraStyles>
        {({ rows, headers, getTableProps, getHeaderProps, getExpandHeaderProps, getRowProps, getExpandedRowProps }) => (
          <TableContainer>
            <Table {...getTableProps()}>
              <TableHead>
                <TableRow>
                  <TableExpandHeader enableToggle {...getExpandHeaderProps()} />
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
                {rows.map((row, i) => {
                  const group = observationGroups[i];
                  const { key, ...rowProps } = getRowProps({ row });
                  return (
                    <React.Fragment key={row.id}>
                      <TableExpandRow key={key} {...rowProps}>
                        {row.cells.map((cell) => (
                          <TableCell key={cell.id}>{cell?.value}</TableCell>
                        ))}
                      </TableExpandRow>
                      {row.isExpanded ? (
                        <TableExpandedRow {...getExpandedRowProps({ row })} colSpan={headers.length + 1}>
                          <ObservationGroupDetails group={group} />
                        </TableExpandedRow>
                      ) : (
                        <TableExpandedRow className={styles.hiddenRow} colSpan={headers.length + 1} />
                      )}
                    </React.Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </DataTable>
    </div>
  );
};

export default React.memo(PatientObservationGroupTable);
