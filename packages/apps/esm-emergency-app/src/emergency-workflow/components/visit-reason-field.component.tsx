import { TextInput } from '@carbon/react';
import { useConfig } from '@openmrs/esm-framework';
import React, { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Option, OptionList } from '../../components/option-list.component';
import { PriorityTag } from '../../components/priority-tag.component';
import type { Config } from '../../config-schema';
import { maxReasonLength } from '../../utils/priority-comment';
import { getPriorityConfigByLevel } from '../../utils/priority-helpers';
import { matchesSearch } from '../../utils/search';
import type { TriageProblem } from '../triage-problems';

const minimumSearchLength = 3;

interface VisitReasonFieldProps {
  invalid?: boolean;
  onChange: (reason: string) => void;
  problems: Array<TriageProblem>;
  value: string;
}

/**
 * The reason for the visit, in the words of the professional. While they write, it offers the
 * problems of the standard that match, because each one already has a priority.
 */
const VisitReasonField: React.FC<VisitReasonFieldProps> = ({ invalid, onChange, problems, value }) => {
  const { t } = useTranslation();
  const { priorityConfigs } = useConfig<Config>();
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const search = value.trim();
  const isChosen = problems.some(({ name }) => name === search);
  const matches =
    search.length >= minimumSearchLength && !isChosen ? problems.filter(({ name }) => matchesSearch(name, search)) : [];

  return (
    <div>
      <TextInput
        autoComplete="off"
        // The list of problems goes right under the field.
        helperText={
          matches.length > 0
            ? undefined
            : t('visitReasonHelp', 'Escríbalo o elija un problema de la lista de la norma.')
        }
        id={id}
        invalid={invalid}
        invalidText={t('writeVisitReason', 'Escriba el motivo de consulta.')}
        labelText={t('visitReason', 'Motivo de consulta')}
        maxLength={maxReasonLength}
        onChange={(event) => onChange(event.target.value)}
        ref={inputRef}
        value={value}
      />
      {matches.length > 0 && (
        <OptionList label={t('matchingProblems', 'Problemas que coinciden')}>
          {matches.map(({ name, priority: level }) => {
            const priority = getPriorityConfigByLevel(level, priorityConfigs);
            return (
              <Option
                key={`${level} ${name}`}
                onChoose={(isKeyboard) => {
                  onChange(name);
                  if (isKeyboard) inputRef.current?.focus();
                }}
              >
                <span>{name}</span>
                {priority && <PriorityTag color={priority.color} label={priority.label} />}
              </Option>
            );
          })}
        </OptionList>
      )}
    </div>
  );
};

export default VisitReasonField;
