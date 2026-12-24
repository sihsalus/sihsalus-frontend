import { Button, Select, SelectItem, Tag, TextInput } from '@carbon/react';
import { useConfig, useDebounce } from '@openmrs/esm-framework';
import { fetchDiagnosisConceptsByName } from '@openmrs/esm-patient-common-lib';
import React, { useId, useRef, useState } from 'react';
import { useController } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import useSWR from 'swr';
import { Option, OptionList } from '../components/option-list.component';
import type { Config } from '../config-schema';
import type { AttentionFormValues } from './attention-form.types';
import {
  type DiagnosisType,
  diagnosisTypes,
  formatDiagnosis,
  type NoteDiagnosis,
  toNoteDiagnosis,
} from './attention-note';
import styles from './diagnoses-field.scss';
import { useNoteLabels } from './useNoteLabels';

const minimumSearchLength = 3;
const maxOptions = 20;

interface DiagnosesFieldProps {
  isLocked: boolean;
  isRequired: boolean;
}

/** The diagnoses of a note, from the CIE-10 catalog. The first one is the main one. */
const DiagnosesField: React.FC<DiagnosesFieldProps> = ({ isLocked, isRequired }) => {
  const { t } = useTranslation();
  const labels = useNoteLabels();
  const { attentionEncounter } = useConfig<Config>();
  const id = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const { field, fieldState } = useController<AttentionFormValues, 'diagnoses'>({
    name: 'diagnoses',
    rules: {
      validate: (diagnoses) =>
        !isRequired || diagnoses.length > 0 || t('chooseDiagnosis', 'Elija al menos un diagnóstico.'),
    },
  });
  const chosen = field.value;

  const [search, setSearch] = useState('');
  const term = useDebounce(search.trim(), 300);
  const { data: concepts, error } = useSWR(
    term.length >= minimumSearchLength
      ? ['emergency-diagnoses', attentionEncounter.diagnosisConceptClassUuid, term]
      : null,
    ([, conceptClassUuid, text]) => fetchDiagnosisConceptsByName(text, conceptClassUuid),
    { revalidateOnFocus: false },
  );
  const isSearching = search.trim().length >= minimumSearchLength && !isLocked;
  const isReady = term === search.trim() && Boolean(concepts || error);
  const options = (isSearching && isReady && concepts ? concepts : [])
    .filter(({ uuid }) => !chosen.some(({ conceptUuid }) => conceptUuid === uuid))
    .map((concept) => toNoteDiagnosis(concept));

  /** The button that was pressed disappears: whoever uses a keyboard goes back to the search. */
  const change = (diagnoses: Array<NoteDiagnosis>, isKeyboard: boolean) => {
    field.onChange(diagnoses);
    if (isKeyboard) searchRef.current?.focus();
  };
  const without = ({ conceptUuid }: NoteDiagnosis) => chosen.filter((other) => other.conceptUuid !== conceptUuid);

  const getSearchMessage = () => {
    if (!isReady) return t('searching', 'Buscando...');
    if (error) return t('diagnosisSearchFailed', 'No se pudo buscar. Intente otra vez.');
    if (options.length === 0)
      return t('noDiagnosisMatches', 'No se encontró. Pruebe con otra palabra o con el código.');
    return options.length > maxOptions ? t('moreDiagnoses', 'Hay más resultados. Escriba más letras.') : '';
  };

  return (
    <div className={styles.field}>
      <div>
        <TextInput
          autoComplete="off"
          helperText={isSearching ? getSearchMessage() : t('diagnosisSearchHelp', 'Por nombre o por código CIE-10.')}
          id={id}
          // The result of the search takes the place of the error.
          invalid={Boolean(fieldState.error) && !isSearching}
          invalidText={fieldState.error?.message}
          labelText={t('searchDiagnosis', 'Buscar diagnóstico')}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            // It is a search: it must not save the note.
            if (event.key === 'Enter') event.preventDefault();
          }}
          readOnly={isLocked}
          ref={(element: HTMLInputElement | null) => {
            searchRef.current = element;
            field.ref(element);
          }}
          value={search}
        />
        {options.length > 0 && (
          <OptionList label={t('matchingDiagnoses', 'Diagnósticos que coinciden')}>
            {options.slice(0, maxOptions).map((diagnosis) => (
              <Option
                key={diagnosis.conceptUuid}
                onChoose={(isKeyboard) => {
                  change([...chosen, diagnosis], isKeyboard);
                  setSearch('');
                }}
              >
                {formatDiagnosis(diagnosis)}
              </Option>
            ))}
          </OptionList>
        )}
      </div>
      {chosen.length > 0 && (
        <ol aria-label={t('chosenDiagnoses', 'Diagnósticos elegidos')} className={styles.chosen}>
          {chosen.map((diagnosis, index) => {
            const { conceptUuid, name, type } = diagnosis;
            const getLabel = (label: string) => `${label}: ${name}`;

            return (
              <li className={styles.diagnosis} key={conceptUuid}>
                <p className={styles.name}>{formatDiagnosis(diagnosis)}</p>
                <Button
                  aria-label={getLabel(t('remove', 'Quitar'))}
                  disabled={isLocked}
                  kind="ghost"
                  onClick={(event) => change(without(diagnosis), event.detail === 0)}
                  size="sm"
                >
                  {t('remove', 'Quitar')}
                </Button>
                <Select
                  className={styles.type}
                  disabled={isLocked}
                  hideLabel
                  id={`${id}-type-${conceptUuid}`}
                  labelText={getLabel(t('diagnosisType', 'Tipo de diagnóstico'))}
                  onChange={(event) => {
                    const newType = event.target.value as DiagnosisType;
                    field.onChange(chosen.map((other) => (other === diagnosis ? { ...other, type: newType } : other)));
                  }}
                  size="sm"
                  value={type}
                >
                  {diagnosisTypes.map((option) => (
                    <SelectItem key={option} text={labels.diagnosisTypes[option]} value={option} />
                  ))}
                </Select>
                {index === 0 ? (
                  <Tag as="span" size="md" type="blue">
                    {t('mainDiagnosis', 'Principal')}
                  </Tag>
                ) : (
                  <Button
                    aria-label={getLabel(t('makeMainDiagnosis', 'Hacer principal'))}
                    disabled={isLocked}
                    kind="ghost"
                    onClick={(event) => change([diagnosis, ...without(diagnosis)], event.detail === 0)}
                    size="sm"
                  >
                    {t('makeMainDiagnosis', 'Hacer principal')}
                  </Button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
};

export default DiagnosesField;
