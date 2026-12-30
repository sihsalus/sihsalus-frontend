import { DataTableSkeleton, MenuButton, MenuItem } from '@carbon/react';
import {
  formatDate,
  getCoreTranslation,
  getUserFacingErrorMessage,
  isDesktop,
  parseDate,
  showModal,
  showSnackbar,
  TablePagination,
  useLayoutType,
  usePagination,
} from '@openmrs/esm-framework';
import React, { useMemo, useState } from 'react';
import { useSWRConfig } from 'swr';

import { CardHeader } from '../cards';
import { EmptyDataIllustration } from '../empty-state';
import { ErrorState } from '../error-state';
import { ListFilter } from '../list-page';
import { launchPatientWorkspace, useLaunchWorkspaceRequiringVisit } from '../workspaces';
import {
  deleteEncounter,
  type FormEncountersEntry,
  getAnswersUrl,
  getFormTitle,
  useFormEntries,
  usePatientEncounters,
} from './form-encounters.resource';
import styles from './form-encounters.scss';
import { FormEncountersTable } from './form-encounters-table.component';
import { MissingFormNotice } from './missing-form-notice.component';

const pageSizes = [10, 20, 50];
const patientFormEntryWorkspace = 'patient-form-entry-workspace';

interface FormEncountersProps {
  /** Whether the user can record, correct and delete. */
  canEdit: boolean;
  emptyText: string;
  /** The forms whose records are shown. Keep the same array between renders. */
  forms: Array<FormEncountersEntry>;
  patientUuid: string;
  title: string;
}

/** The records of a patient that were made with some forms, whichever their version, to read, add and correct them. */
export const FormEncounters: React.FC<FormEncountersProps> = ({
  canEdit,
  emptyText,
  forms: entries,
  patientUuid,
  title: headerTitle,
}) => {
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const { mutate: refreshCache } = useSWRConfig();
  const launchNewForm = useLaunchWorkspaceRequiringVisit(patientFormEntryWorkspace);
  const { forms, formsForPatient, error: formsError, isLoading: isLoadingForms } = useFormEntries(entries, patientUuid);
  const {
    encounters,
    error: encountersError,
    isLoading: isLoadingEncounters,
    mutate: refreshEncounters,
  } = usePatientEncounters(patientUuid);
  const [selectedTitle, setSelectedTitle] = useState('');
  const [pageSize, setPageSize] = useState(pageSizes[0]);

  const rows = useMemo(
    () =>
      (encounters ?? []).flatMap(({ uuid, encounterDatetime, encounterProviders, form, visit }) => {
        const title = getFormTitle(form, forms);
        return form && title
          ? [
              {
                id: uuid,
                date: formatDate(parseDate(encounterDatetime)),
                title,
                professional: encounterProviders?.[0]?.provider?.person?.display ?? '--',
                visitType: visit?.visitType?.display ?? '--',
                formUuid: form.uuid,
              },
            ]
          : [];
      }),
    [encounters, forms],
  );
  const titles = [...new Set(rows.map(({ title }) => title))];
  const filter = titles.includes(selectedTitle) ? selectedTitle : '';
  const filteredRows = filter ? rows.filter(({ title }) => title === filter) : rows;
  const { results, currentPage, goTo } = usePagination(filteredRows, pageSize);

  if (isLoadingEncounters || isLoadingForms) {
    return <DataTableSkeleton columnCount={4} role="progressbar" rowCount={5} showHeader={false} showToolbar={false} />;
  }

  if (encountersError || formsError) {
    return <ErrorState error={encountersError ?? formsError} headerTitle={headerTitle} />;
  }

  const getFormProps = (formUuid: string, workspaceTitle: string, encounterUuid = '') => ({
    workspaceTitle,
    mutateForm: () => {
      void refreshEncounters();
      if (encounterUuid) {
        void refreshCache(getAnswersUrl(encounterUuid));
      }
    },
    formInfo: { encounterUuid, formUuid, patientUuid, visitTypeUuid: '', visitUuid: '' },
  });

  const editEncounter = (encounterUuid: string) => {
    const row = rows.find(({ id }) => id === encounterUuid);
    if (row) {
      launchPatientWorkspace(patientFormEntryWorkspace, getFormProps(row.formUuid, row.title, encounterUuid));
    }
  };

  const confirmDeletion = (encounterUuid: string) => {
    const close = showModal('delete-encounter-modal', {
      close: () => close(),
      encounterTypeName: rows.find(({ id }) => id === encounterUuid)?.title,
      onConfirmation: () => {
        close();
        deleteEncounter(encounterUuid).then(
          () => {
            void refreshEncounters();
            showSnackbar({ kind: 'success', title: getCoreTranslation('recordDeleted') });
          },
          (reason) =>
            showSnackbar({
              kind: 'error',
              title: getCoreTranslation('notDeleted'),
              subtitle: getUserFacingErrorMessage(reason, getCoreTranslation('tryAgain')),
            }),
        );
      },
    });
  };

  return (
    <div>
      {canEdit && formsForPatient.length === 0 ? <MissingFormNotice /> : null}
      <section aria-label={headerTitle} className={styles.card}>
        <CardHeader title={headerTitle}>
          {canEdit && formsForPatient.length > 0 ? (
            <MenuButton kind="ghost" label={getCoreTranslation('add')} menuAlignment="bottom-end" size={size}>
              {formsForPatient.map(({ title, uuid }) => (
                <MenuItem key={uuid} label={title} onClick={() => launchNewForm(getFormProps(uuid, title))} />
              ))}
            </MenuButton>
          ) : null}
        </CardHeader>
        {titles.length > 1 ? (
          <div className={styles.filter}>
            <ListFilter
              label={getCoreTranslation('form')}
              onChange={(title) => {
                setSelectedTitle(title);
                goTo(1);
              }}
              options={titles.map((title) => ({ label: title, value: title }))}
              value={filter}
            />
          </div>
        ) : null}
        {rows.length > 0 ? (
          <>
            <FormEncountersTable
              canEdit={canEdit}
              onDelete={confirmDeletion}
              onEdit={editEncounter}
              rows={results}
              title={headerTitle}
            />
            {filteredRows.length > pageSizes[0] ? (
              <TablePagination
                onChange={({ page, pageSize: nextPageSize }) => {
                  setPageSize(nextPageSize);
                  goTo(page);
                }}
                page={currentPage}
                pageSize={pageSize}
                pageSizes={pageSizes}
                totalItems={filteredRows.length}
              />
            ) : null}
          </>
        ) : (
          <div className={styles.empty}>
            <EmptyDataIllustration />
            <p>{emptyText}</p>
          </div>
        )}
      </section>
    </div>
  );
};
