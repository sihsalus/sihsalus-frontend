import { TextInput } from '@carbon/react';
import { useConfig } from '@openmrs/esm-framework';
import React, { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { PriorityTag } from '../../components/priority-tag.component';
import type { Config } from '../../config-schema';
import { maxReasonLength } from '../../utils/priority-comment';
import { getPriorityConfigByLevel } from '../../utils/priority-helpers';
import { matchesSearch } from '../../utils/search';
import type { TriageProblem } from '../triage-problems';
import styles from './visit-reason-field.component.scss';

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
        <ul aria-label={t('matchingProblems', 'Problemas que coinciden')} className={styles.problems}>
          {matches.map(({ name, priority: level }) => {
            const priority = getPriorityConfigByLevel(level, priorityConfigs);
            return (
              <li key={`${level} ${name}`}>
                <button
                  className={styles.problem}
                  onClick={(event) => {
                    onChange(name);
                    // The list disappears. Only for a keyboard, so that a tablet does not open its own.
                    if (event.detail === 0) inputRef.current?.focus();
                  }}
                  type="button"
                >
                  <span>{name}</span>
                  {priority && <PriorityTag color={priority.color} label={priority.label} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default VisitReasonField;
