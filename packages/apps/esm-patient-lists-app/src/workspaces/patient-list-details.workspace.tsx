import { Button } from '@carbon/react';
import { ArrowLeftIcon, formatDate, parseDate, Workspace2 } from '@openmrs/esm-framework';
import { ErrorState, type PatientWorkspace2DefinitionProps } from '@openmrs/esm-patient-common-lib';
import React, { type ComponentProps, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { type MappedList, usePatientListMembers } from '../patient-lists.resource';
import styles from './patient-list-details.scss';
import PatientListDetailsTable from './patient-list-details-table.component';

export interface PatientListDetailsWorkspaceProps {
  list: MappedList;
}

const PatientListDetailsWorkspace: React.FC<
  PatientWorkspace2DefinitionProps<PatientListDetailsWorkspaceProps, object>
> = ({ workspaceProps: { list }, closeWorkspace }) => {
  const { t } = useTranslation();
  const { listMembers, isLoading, error } = usePatientListMembers(list.id);
  const title = list.name || t('patientListDetailWorkspaceTitle', 'Patient List Details');

  const closeListDetailsWorkspace = useCallback(() => closeWorkspace(), [closeWorkspace]);

  return (
    <Workspace2 title={title} hasUnsavedChanges={false}>
      <main className={styles.container}>
        <section className={styles.header}>
          <h4 className={styles.description}>{list.description ?? '--'}</h4>
          <p className={styles.details}>
            {list.size} {t('patients', 'patients')} &middot;{' '}
            <span className={styles.label}>{t('createdOn', 'Created on')}:</span>{' '}
            {list.startDate ? formatDate(parseDate(list.startDate)) : null}
          </p>
        </section>
        <div className={styles.backButton}>
          <Button
            kind="ghost"
            renderIcon={(props: ComponentProps<typeof ArrowLeftIcon>) => <ArrowLeftIcon size={24} {...props} />}
            iconDescription="Back to patient lists"
            size="sm"
            onClick={closeListDetailsWorkspace}
          >
            <span>{t('backToPatientLists', 'Back to patient lists')}</span>
          </Button>
        </div>
        <section className={styles.tableContainer}>
          {error ? (
            <div className={styles.errorContainer}>
              <ErrorState error={error} headerTitle={title} />
            </div>
          ) : (
            <PatientListDetailsTable isLoading={isLoading} listMembers={listMembers} />
          )}
        </section>
      </main>
    </Workspace2>
  );
};

export default PatientListDetailsWorkspace;
