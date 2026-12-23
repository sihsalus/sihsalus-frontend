import { Dropdown, NumberInput } from '@carbon/react';
import {
  shouldPreventPlainNumberKey,
  shouldPreventPlainNumberPaste,
  validatePlainNumberInput,
} from '@openmrs/esm-utils';
import React, { useCallback, useState } from 'react';
import { type ControllerFieldState, type ControllerRenderProps } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type ImmunizationSequenceDefinition } from '../../types/fhir-immunization-domain';
import styles from './../immunizations-form.scss';

const doseNumberConstraints = { integer: true, min: 1, nonNegative: true };

/** Option for doses outside the routine schedule, such as those of special populations. Never stored. */
const otherDose = -1;

export const DoseInput: React.FC<{
  vaccine: string;
  sequences: ImmunizationSequenceDefinition[];
  field: Pick<ControllerRenderProps<{ doseNumber?: number | null }, 'doseNumber'>, 'value' | 'onChange'>;
  fieldState: ControllerFieldState;
  warningMessage?: string;
}> = ({ vaccine, sequences, field, fieldState, warningMessage }) => {
  const { t } = useTranslation();
  const showWarning = !!warningMessage && !fieldState.error;
  const [usesOtherDose, setUsesOtherDose] = useState(false);

  const definition = sequences?.find((sequence) => sequence.vaccineConceptUuid === vaccine);
  const vaccineSequences = definition?.sequences ?? [];
  const scheduledDoses = vaccineSequences.map((sequence) => sequence.sequenceNumber);
  // A recorded number outside the schedule keeps its own option.
  const isRecordedOutsideSchedule = !usesOtherDose && field.value != null && !scheduledDoses.includes(field.value);
  const showsNumberInput = !vaccineSequences.length || usesOtherDose;
  const helperText = [
    vaccineSequences.find((sequence) => sequence.sequenceNumber === field.value)?.condition,
    definition?.catchUpNote,
  ]
    .filter(Boolean)
    .join('. ');

  // Dose history produces a warning in the workspace, never an eligibility
  // decision. Repeated annual doses and corrections must remain recordable.

  const handleChange = useCallback(
    (_event, { value }) => {
      const parsedValue = validatePlainNumberInput(value ?? '', doseNumberConstraints).parsedValue;
      field.onChange(parsedValue ?? null);
    },
    [field],
  );

  const handleKeyDown = useCallback((event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    if (shouldPreventPlainNumberKey(event.key, doseNumberConstraints)) {
      event.preventDefault();
    }
  }, []);

  const handlePaste = useCallback((event: React.ClipboardEvent<HTMLInputElement>) => {
    if (shouldPreventPlainNumberPaste(event.clipboardData.getData('text'), doseNumberConstraints)) {
      event.preventDefault();
    }
  }, []);

  const getDoseLabel = (doseNumber?: number | null) => {
    if (doseNumber == null) {
      return '';
    }
    return doseNumber === otherDose
      ? t('otherDose', 'Another dose')
      : (vaccineSequences.find((sequence) => sequence.sequenceNumber === doseNumber)?.sequenceLabel ??
          t('doseNumber', 'Dose {{number}}', { number: doseNumber }));
  };

  return (
    <div className={styles.row}>
      {vaccineSequences.length ? (
        <Dropdown
          helperText={helperText}
          id="sequence"
          invalid={!usesOtherDose && !!fieldState.error}
          invalidText={fieldState.error?.message}
          items={[...scheduledDoses, ...(isRecordedOutsideSchedule ? [field.value] : []), otherDose]}
          itemToString={getDoseLabel}
          label={t('pleaseSelect', 'Please select')}
          onChange={({ selectedItem }) => {
            setUsesOtherDose(selectedItem === otherDose);
            field.onChange(selectedItem === otherDose ? null : selectedItem);
          }}
          selectedItem={usesOtherDose ? otherDose : field.value}
          titleText={t('sequence', 'Sequence')}
          warn={!usesOtherDose && showWarning}
          warnText={warningMessage}
        />
      ) : null}
      {showsNumberInput ? (
        <NumberInput
          allowEmpty
          disableWheel
          hideSteppers
          id="doseNumber"
          invalid={!!fieldState.error}
          invalidText={fieldState.error?.message}
          label={t('doseNumberWithinSeries', 'Dose number within series')}
          min={1}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          required
          value={field.value ?? ''}
          warn={showWarning}
          warnText={warningMessage}
        />
      ) : null}
    </div>
  );
};
