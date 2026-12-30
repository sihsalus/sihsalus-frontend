import {
  Button,
  DataTable,
  DataTableSkeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '@carbon/react';
import { Add, Edit } from '@carbon/react/icons';
import { formatDate, parseDate, useConfig, userHasAccess, useSession } from '@openmrs/esm-framework';
import {
  CardHeader,
  EmptyState,
  ErrorState,
  getObsFromEncounter,
  launchPatientWorkspace,
} from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from '../../config-schema';
import { missedFollowUpEditPrivilege, patientFormEntryWorkspace } from '../../utils/constants';
import { usePublishedForms } from '../../utils/published-forms';
import MissingFormNotice from '../missing-form-notice.component';
import { useMissedFollowUp } from './missed-follow-up.resource';

import styles from './missed-follow-up.scss';

interface MissedFollowUpProps {
  patientUuid: string;
}

const MissedFollowUp: React.FC<MissedFollowUpProps> = ({ patientUuid }) => {
  const { t } = useTranslation();
  const { concepts, formsList } = useConfig<ConfigObject>();
  const headerTitle = t('missedFollowUp', 'Pérdida en el seguimiento');
  const { encounters, isLoading, error, mutate } = useMissedFollowUp(patientUuid);
  const { findForm, error: formsError, isLoading: isLoadingForms } = usePublishedForms();
  const session = useSession();
  const canEdit = userHasAccess(missedFollowUpEditPrivilege, session?.user);
  const form = findForm(formsList.defaulterTracingFormUuid);
  const canRecord = canEdit && Boolean(form);

  const openMissedFollowUpForm = (encounterUuid = '') => {
    launchPatientWorkspace(patientFormEntryWorkspace, {
      workspaceTitle: headerTitle,
      mutateForm: mutate,
      formInfo: {
        encounterUuid,
        formUuid: form.uuid,
        patientUuid,
        visitTypeUuid: '',
        visitUuid: '',
      },
    });
  };

  const tableHeader = [
    {
      key: 'missedAppointmentDate',
      header: t('missedAppointmentDate', 'Fecha de cita perdida'),
    },
    {
      key: 'visitDate',
      header: t('followUpDate', 'Fecha de seguimiento'),
    },
    {
      key: 'tracingType',
      header: t('followUpType', 'Tipo de seguimiento'),
    },
    {
      key: 'tracingNumber',
      header: t('followUpNumber', 'N.º de seguimiento'),
    },
    {
      key: 'contacted',
      header: t('contacted', 'Contactado'),
    },
    {
      key: 'finalOutcome',
      header: t('finalOutcome', 'Resultado final'),
    },
  ];

  const tableRows = encounters.map((encounter) => ({
    id: encounter.uuid,
    missedAppointmentDate: getObsFromEncounter(encounter, concepts.missedAppointmentDateUuid, true),
    visitDate: formatDate(parseDate(encounter.encounterDatetime)),
    tracingType: getObsFromEncounter(encounter, concepts.tracingTypeUuid),
    tracingNumber: getObsFromEncounter(encounter, concepts.tracingNumberUuid),
    contacted: getObsFromEncounter(encounter, concepts.contactedUuid),
    finalOutcome: getObsFromEncounter(encounter, concepts.tracingOutcomeUuid),
  }));

  if (isLoading || isLoadingForms) {
    return <DataTableSkeleton headers={tableHeader} aria-label={headerTitle} />;
  }

  if (error || formsError) {
    return <ErrorState error={error ?? formsError} headerTitle={headerTitle} />;
  }

  return (
    <div>
      {canEdit && !form ? <MissingFormNotice /> : null}
      {encounters.length === 0 ? (
        <EmptyState
          displayText={t('missedFollowUpEpisodes', 'episodios de pérdida de seguimiento')}
          headerTitle={headerTitle}
          launchForm={canRecord ? () => openMissedFollowUpForm() : undefined}
        />
      ) : (
        <div className={styles.widgetCard}>
          <CardHeader title={headerTitle}>
            {canRecord ? (
              <Button kind="ghost" onClick={() => openMissedFollowUpForm()} renderIcon={Add} size="md">
                {t('add', 'Add')}
              </Button>
            ) : null}
          </CardHeader>
          <DataTable
            useZebraStyles
            size="sm"
            rows={tableRows}
            headers={tableHeader}
            render={({ rows, headers, getHeaderProps, getRowProps, getTableProps, getTableContainerProps }) => (
              <TableContainer {...getTableContainerProps()}>
                <Table size="sm" {...getTableProps()} aria-label={headerTitle}>
                  <TableHead>
                    <TableRow>
                      {headers.map((header) => (
                        <TableHeader key={header.key} {...getHeaderProps({ header })}>
                          {header.header}
                        </TableHeader>
                      ))}
                      {canRecord ? <TableHeader aria-label={t('actions', 'Actions')} /> : null}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.id} {...getRowProps({ row })}>
                        {row.cells.map((cell) => (
                          <TableCell key={cell.id}>{cell.value}</TableCell>
                        ))}
                        {canRecord ? (
                          <TableCell>
                            <Button
                              kind="ghost"
                              onClick={() => openMissedFollowUpForm(row.id)}
                              renderIcon={Edit}
                              size="sm"
                            >
                              {t('edit', 'Edit')}
                            </Button>
                          </TableCell>
                        ) : null}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          />
        </div>
      )}
    </div>
  );
};

export default MissedFollowUp;
