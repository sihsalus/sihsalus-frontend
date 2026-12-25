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
import {
  AddIcon,
  formatDate,
  launchWorkspace2,
  parseDate,
  useConfig,
  useLayoutType,
  usePagination,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import {
  CardHeader,
  EmptyState,
  ErrorState,
  PatientChartPagination,
  useVisitOrOfflineVisit,
} from '@openmrs/esm-patient-common-lib';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { type ComponentProps, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { ImmunizationConfigObject } from '../config-schema';
import { immunizationEditPrivilege, immunizationPrivilege } from '../constants';
import { useImmunizations } from '../hooks/useImmunizations';
import type { ImmunizationGrouped } from '../types';
import {
  scheduleEntriesToSequenceDefinitions,
  useVaccinationSchedule,
} from '../vaccine-scheduling-builder/vaccination-schedule.resource';
import SequenceTable from './components/immunizations-sequence-table.component';
import ImmunizationEncounterRepairState from './immunization-encounter-repair-state.component';
import styles from './immunizations-detailed-summary.scss';
import ScheduledDoses from './scheduled-doses.component';
import { getLatestCompletedDose, immunizationFormSub, linkConfiguredSequences } from './utils';

interface ImmunizationsDetailedSummaryProps {
  patientUuid: string;
  launchStartVisitPrompt: () => void;
}

const ImmunizationsDetailedSummary: React.FC<ImmunizationsDetailedSummaryProps> = ({
  patientUuid,
  launchStartVisitPrompt,
}) => {
  const { t } = useTranslation();
  const session = useSession();
  const canEdit = userHasAccess(immunizationEditPrivilege, session?.user);
  const config = useConfig<ImmunizationConfigObject>();
  const displayText = t('immunizations__lower', 'immunizations');
  const headerTitle = t('immunizations', 'Immunizations');
  const { currentVisit: visitContext } = useVisitOrOfflineVisit(patientUuid);
  const isTablet = useLayoutType() === 'tablet';
  const { scheduleData } = useVaccinationSchedule();
  const sequenceDefinitions = useMemo(() => {
    const scheduleSequences = scheduleEntriesToSequenceDefinitions(scheduleData);
    return scheduleSequences.length ? scheduleSequences : config.sequenceDefinitions;
  }, [config.sequenceDefinitions, scheduleData]);

  const {
    data: existingImmunizations,
    isLoading,
    error,
    isValidating,
    repairableEncounterUuid,
    repairEncounterProvider,
  } = useImmunizations(patientUuid);

  const consolidatedImmunizations = useMemo(() => {
    return linkConfiguredSequences(existingImmunizations, sequenceDefinitions);
  }, [existingImmunizations, sequenceDefinitions]);

  const launchImmunizationsForm = useCallback(() => {
    if (!visitContext) {
      launchStartVisitPrompt();
      return;
    }
    launchWorkspace2('vacunacion-form-workspace');
  }, [visitContext, launchStartVisitPrompt]);

  const recordDose = useCallback(
    (vaccineUuid: string, doseNumber: number | null) => {
      if (visitContext) {
        immunizationFormSub.next({
          vaccineUuid,
          immunizationId: null,
          vaccinationDate: null,
          doseNumber,
          nextDoseDate: null,
          note: '',
          expirationDate: null,
          lotNumber: null,
          manufacturer: null,
        });
      }
      launchImmunizationsForm();
    },
    [launchImmunizationsForm, visitContext],
  );

  const sortedImmunizations = useMemo(() => {
    return consolidatedImmunizations.slice().sort((a, b) => {
      const latestTime = (imm: ImmunizationGrouped) => {
        const latest = getLatestCompletedDose(imm.existingDoses);
        return latest ? new Date(latest.occurrenceDateTime).getTime() : 0;
      };
      return latestTime(b) - latestTime(a);
    });
  }, [consolidatedImmunizations]);

  const tableHeader = useMemo(
    () => [
      { key: 'vaccine', header: t('vaccine', 'Vaccine') },
      {
        key: 'recentVaccination',
        header: t('recentVaccination', 'Recent vaccination'),
      },
      { key: 'add', header: '' },
    ],
    [t],
  );

  const tableRows = useMemo(
    () =>
      sortedImmunizations?.map((immunization) => {
        const latestDose = getLatestCompletedDose(immunization.existingDoses);

        const hasDoses = !!latestDose;
        const hasSequences = immunization.sequences?.length > 0;

        const sequenceLabel = hasSequences
          ? immunization.sequences.find((seq) => seq.sequenceNumber === latestDose?.doseNumber)?.sequenceLabel
          : null;

        const occurrenceDate = hasDoses
          ? `${t('lastDoseOnDate', 'Last dose on {{date}}', {
              date: formatDate(parseDate(latestDose.occurrenceDateTime), {
                mode: 'standard',
                noToday: true,
                time: false,
              }),
            })}, ${sequenceLabel ?? t('doseNumber', 'Dose {{number}}', { number: latestDose.doseNumber })}`
          : '';

        return {
          id: immunization.vaccineUuid,
          vaccine: immunization.vaccineName,
          recentVaccination: occurrenceDate,
          add: canEdit ? (
            <Button
              hasIconOnly
              iconDescription={t('add', 'Add')}
              kind="ghost"
              onClick={() => recordDose(immunization.vaccineUuid, null)}
              renderIcon={(props: ComponentProps<typeof AddIcon>) => <AddIcon size={16} {...props} />}
              size="sm"
            />
          ) : null,
        };
      }),
    [canEdit, recordDose, sortedImmunizations, t],
  );

  const { results: paginatedImmunizations, currentPage, goTo } = usePagination(tableRows, 10);

  const immunizationsByVaccineUuid = useMemo(
    () => new Map(sortedImmunizations?.map((immunization) => [immunization.vaccineUuid, immunization]) ?? []),
    [sortedImmunizations],
  );

  const content =
    isLoading || !sortedImmunizations ? (
      <DataTableSkeleton role="progressbar" />
    ) : error && repairableEncounterUuid ? (
      <ImmunizationEncounterRepairState headerTitle={headerTitle} onRepair={repairEncounterProvider} />
    ) : error ? (
      <ErrorState error={error} headerTitle={headerTitle} />
    ) : sortedImmunizations?.length ? (
      <div className={styles.widgetCard}>
        <CardHeader title={headerTitle}>
          <span>{isValidating ? <InlineLoading /> : null}</span>
          {canEdit ? (
            <Button
              data-testid="add-immunizations-button"
              iconDescription={t('addImmunizations', 'Add immunizations')}
              kind="ghost"
              renderIcon={(props: ComponentProps<typeof AddIcon>) => <AddIcon size={16} {...props} />}
              onClick={launchImmunizationsForm}
            >
              {t('add', 'Add')}
            </Button>
          ) : null}
        </CardHeader>

        <DataTable rows={paginatedImmunizations} headers={tableHeader} size={isTablet ? 'lg' : 'sm'} useZebraStyles>
          {({
            rows,
            headers,
            getExpandedRowProps,
            getHeaderProps,
            getRowProps,
            getTableProps,
            getExpandHeaderProps,
          }) => (
            <TableContainer>
              <Table aria-label="immunizations summary" size={isTablet ? 'md' : 'sm'} {...getTableProps()}>
                <TableHead>
                  <TableRow>
                    <TableExpandHeader enableToggle {...getExpandHeaderProps()} />
                    {headers.map((header) => {
                      const { key, ...headerProps } = getHeaderProps({
                        header,
                      });

                      return (
                        <TableHeader key={key} {...headerProps}>
                          {header.header}
                        </TableHeader>
                      );
                    })}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((row) => {
                    const immunization = immunizationsByVaccineUuid.get(row.id);

                    return (
                      <React.Fragment key={row.id}>
                        {(() => {
                          const { key, ...rowProps } = getRowProps({ row });

                          return (
                            <TableExpandRow key={key} {...rowProps}>
                              {row.cells.map((cell) => (
                                <TableCell key={cell.id}>{cell.value}</TableCell>
                              ))}
                            </TableExpandRow>
                          );
                        })()}
                        {row.isExpanded ? (
                          <TableExpandedRow {...getExpandedRowProps({ row })} colSpan={headers.length + 2}>
                            {immunization && (
                              <SequenceTable
                                immunizationsByVaccine={immunization}
                                launchPatientImmunizationForm={launchImmunizationsForm}
                                patientUuid={patientUuid}
                              />
                            )}
                          </TableExpandedRow>
                        ) : (
                          <TableExpandedRow className={styles.hiddenRow} colSpan={headers.length + 2} />
                        )}
                      </React.Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </DataTable>
        <div className={styles.paginationContainer}>
          <PatientChartPagination
            totalItems={tableRows?.length}
            pageSize={10}
            onPageNumberChange={({ page }) => goTo(page)}
            pageNumber={currentPage}
            currentItems={paginatedImmunizations?.length}
          />
        </div>
      </div>
    ) : (
      <EmptyState
        displayText={displayText}
        headerTitle={headerTitle}
        launchForm={canEdit ? launchImmunizationsForm : undefined}
      />
    );

  return (
    <RequirePrivilege privilege={immunizationPrivilege}>
      {/* A single element, because the chart gives the height of the whole widget to each one. */}
      <div className={styles.cards}>
        {!isLoading && !error && (
          <ScheduledDoses
            patientUuid={patientUuid}
            definitions={sequenceDefinitions}
            immunizations={consolidatedImmunizations}
            onRecordDose={canEdit ? recordDose : undefined}
          />
        )}
        {content}
      </div>
    </RequirePrivilege>
  );
};

export default ImmunizationsDetailedSummary;
