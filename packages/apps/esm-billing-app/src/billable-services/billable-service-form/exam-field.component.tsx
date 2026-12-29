import { type FetchResponse, openmrsFetch, restBaseUrl } from '@openmrs/esm-framework';
import { type PickerOption, SearchPicker, usePickerSearch } from '@openmrs/esm-patient-common-lib';
import React, { useMemo } from 'react';
import { type Control, useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import useSWR from 'swr';
import { type ServiceFormValues } from './billable-service-form.workspace';

interface FoundConcept {
  conceptClass?: { display?: string } | null;
  display: string;
  uuid: string;
}

const conceptsUrl = `${restBaseUrl}/concept?v=custom:(uuid,display,conceptClass:(display))&limit=20`;

const noConcepts: Array<FoundConcept> = [];

interface ExamFieldProps {
  control: Control<ServiceFormValues>;
  /** The service that is already charged when an exam is ordered. The server only charges one. */
  findServiceName: (examUuid: string) => string | undefined;
}

/** The laboratory exam that charges the service by itself. */
export const ExamField: React.FC<ExamFieldProps> = ({ control, findServiceName }) => {
  const { t } = useTranslation();
  const { field, fieldState } = useController({
    control,
    name: 'exam',
    rules: {
      validate: (exam: PickerOption | null) => {
        const serviceName = exam && findServiceName(exam.uuid);
        return (
          !serviceName ||
          t('examAlreadyCharged', 'It is already charged with the service {{name}}.', {
            interpolation: { escapeValue: false },
            name: serviceName,
          })
        );
      },
    },
  });

  const { onSearch, search } = usePickerSearch(field.value);
  const {
    data,
    error: searchFailed,
    isLoading,
  } = useSWR<FetchResponse<{ results: Array<FoundConcept> }>, Error>(
    search ? `${conceptsUrl}&q=${encodeURIComponent(search)}` : null,
    openmrsFetch,
    { keepPreviousData: true },
  );
  const found = (search && data?.data?.results) || noConcepts;
  const options = useMemo(
    (): Array<PickerOption> =>
      found.map(({ conceptClass, display, uuid }) => ({ detail: conceptClass?.display, name: display, uuid })),
    [found],
  );

  const getWarning = () => {
    if (searchFailed) {
      return t('examsNotLoaded', 'The exams could not be loaded.');
    }
    return search && !isLoading && !found.length ? t('examNotFound', 'No exam has that name.') : undefined;
  };

  return (
    <SearchPicker
      invalidText={fieldState.error?.message}
      label={t('laboratoryExam', 'Laboratory exam (optional)')}
      onChange={field.onChange}
      onSearch={onSearch}
      options={options}
      ref={field.ref}
      value={field.value}
      warnText={getWarning()}
    />
  );
};
