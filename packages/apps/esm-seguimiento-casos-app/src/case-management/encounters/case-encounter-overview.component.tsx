import { DataTableSkeleton, MenuButton, MenuItem, Select, SelectItem } from '@carbon/react';
import {
  formatDate,
  getUserFacingErrorMessage,
  isDesktop,
  parseDate,
  showModal,
  showSnackbar,
  TablePagination,
  useLayoutType,
  usePagination,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import {
  CardHeader,
  EmptyDataIllustration,
  ErrorState,
  launchPatientWorkspace,
  useLaunchWorkspaceRequiringVisit,
} from '@openmrs/esm-patient-common-lib';
import React, { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSWRConfig } from 'swr';

import { caseMonitoringEditPrivilege, patientFormEntryWorkspace } from '../../utils/constants';
import MissingFormNotice from '../missing-form-notice.component';

import {
  deleteEncounter,
  getCaseFormTitle,
  getObservationsUrl,
  useCaseForms,
  usePatientEncounters,
} from './case-encounters.resource';
import styles from './case-encounters.scss';
import CaseEncounterTable from './components/case-encounter-table.component';

const pageSizes = [10, 20, 50];

interface CaseEncounterOverviewProps {
  patientUuid: string;
}

const CaseEncounterOverview: React.FC<CaseEncounterOverviewProps> = ({ patientUuid }) => {
  const { t } = useTranslation();
  const filterId = useId();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const session = useSession();
  const canEdit = userHasAccess(caseMonitoringEditPrivilege, session?.user);
  const { mutate: refreshCache } = useSWRConfig();
  const launchNewForm = useLaunchWorkspaceRequiringVisit(patientFormEntryWorkspace);
  const { forms, formsForPatient, error: formsError, isLoading: isLoadingForms } = useCaseForms(patientUuid);
  const {
    encounters,
    error: encountersError,
    isLoading: isLoadingEncounters,
    mutate: refreshEncounters,
  } = usePatientEncounters(patientUuid);
  const [selectedTitle, setSelectedTitle] = useState('');
  const [pageSize, setPageSize] = useState(pageSizes[0]);
  const headerTitle = t('caseEncounter', 'Clinical case follow-up');

  const rows = useMemo(
    () =>
      (encounters ?? []).flatMap(({ uuid, encounterDatetime, encounterProviders, form, visit }) => {
        const title = getCaseFormTitle(form, forms);
        return title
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
        void refreshCache(getObservationsUrl(encounterUuid));
      }
    },
    formInfo: { encounterUuid, formUuid, patientUuid, visitTypeUuid: '', visitUuid: '' },
  });

  const editEncounter = (encounterUuid: string) => {
    const { formUuid, title } = rows.find(({ id }) => id === encounterUuid);
    launchPatientWorkspace(patientFormEntryWorkspace, getFormProps(formUuid, title, encounterUuid));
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
            showSnackbar({ kind: 'success', title: t('encounterDeleted', 'Encounter deleted') });
          },
          (reason) =>
            showSnackbar({
              kind: 'error',
              title: t('encounterNotDeleted', "The encounter couldn't be deleted"),
              subtitle: getUserFacingErrorMessage(reason, t('tryAgain', 'Try again.')),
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
            <MenuButton kind="ghost" label={t('add', 'Add')} menuAlignment="bottom-end" size={size}>
              {formsForPatient.map(({ id, published, title }) => (
                <MenuItem key={id} label={title} onClick={() => launchNewForm(getFormProps(published.uuid, title))} />
              ))}
            </MenuButton>
          ) : null}
        </CardHeader>
        {titles.length > 1 ? (
          <div className={styles.filter}>
            <Select
              id={filterId}
              labelText={t('formName', 'Form')}
              onChange={(event) => {
                setSelectedTitle(event.target.value);
                goTo(1);
              }}
              size={size}
              value={filter}
            >
              <SelectItem text={t('all', 'All')} value="" />
              {titles.map((title) => (
                <SelectItem key={title} text={title} value={title} />
              ))}
            </Select>
          </div>
        ) : null}
        {rows.length > 0 ? (
          <>
            <CaseEncounterTable onDelete={confirmDeletion} onEdit={editEncounter} rows={results} />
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
            <p>{t('noEncounterToDisplay', 'There are no follow-up encounters to display for this patient.')}</p>
          </div>
        )}
      </section>
    </div>
  );
};

export default CaseEncounterOverview;
