import { DataTableSkeleton } from '@carbon/react';
import { formatDatetime, ResponsiveWrapper, useLayoutType } from '@openmrs/esm-framework';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ErrorState } from '../error-state';
import styles from './forms-list.scss';
import FormsTable from './forms-table.component';
import type { CompletedFormInfo, Form } from './types';

export type FormsListProps = {
  completedForms?: Array<CompletedFormInfo>;
  error?: Error;
  sectionName?: string;
  handleFormOpen: (form: Form, encounterUuid: string) => void;
};

const normalizeSearch = (value: string) => value.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');

const FormsList: React.FC<FormsListProps> = ({ completedForms, error, sectionName = 'forms', handleFormOpen }) => {
  const { t } = useTranslation();
  const [searchTerm, setSearchTerm] = useState('');
  const isTablet = useLayoutType() === 'tablet';

  const sectionTitle = sectionName === 'forms' ? t('availableForms', 'Formularios disponibles') : t(sectionName);

  const filteredForms = useMemo(() => {
    const query = normalizeSearch(searchTerm);
    if (!query) {
      return completedForms;
    }

    return completedForms?.filter((formInfo) => {
      const formName = formInfo.form.display ?? formInfo.form.name;
      return normalizeSearch(formName).includes(query);
    });
  }, [completedForms, searchTerm]);

  const tableHeaders = useMemo(() => {
    return [
      {
        header: t('formName', 'Formulario'),
        key: 'formName',
      },
      {
        header: t('lastFormRecord', 'Último registro'),
        key: 'lastCompleted',
      },
    ];
  }, [t]);

  const tableRows = useMemo(
    () =>
      filteredForms?.map((formData) => {
        return {
          id: formData.form.uuid,
          lastCompleted: formData.lastCompletedDate ? formatDatetime(formData.lastCompletedDate) : undefined,
          formName: formData.form.display ?? formData.form.name,
          formUuid: formData.form.uuid,
          encounterUuid: formData?.associatedEncounters[0]?.uuid,
          form: formData.form,
        };
      }) ?? [],
    [filteredForms],
  );

  if (error) {
    return <ErrorState error={error} headerTitle={sectionTitle} />;
  }

  if (!completedForms) {
    return <DataTableSkeleton role="progressbar" aria-label={sectionTitle} />;
  }

  return (
    <ResponsiveWrapper>
      {(sectionName !== 'forms' || completedForms.length === 0) && (
        <div className={isTablet ? styles.tabletHeading : styles.desktopHeading}>
          <h4>{sectionTitle}</h4>
        </div>
      )}
      {completedForms.length === 0 ? (
        <p role="status">{t('noAvailableFormsForVisit', 'No hay formularios disponibles para esta atención.')}</p>
      ) : (
        <FormsTable
          tableHeaders={tableHeaders}
          tableRows={tableRows}
          isTablet={isTablet}
          handleSearch={setSearchTerm}
          searchTerm={searchTerm}
          handleFormOpen={handleFormOpen}
        />
      )}
    </ResponsiveWrapper>
  );
};

export default FormsList;
