import { TextArea } from '@carbon/react';
import classNames from 'classnames';
import React from 'react';
import { useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { AttentionFormValues } from './attention-form.types';
import type { NoteText } from './attention-note';
import styles from './note-text-field.scss';
import { useNoteLabels } from './useNoteLabels';

export interface NoteTextFieldProps {
  helperText?: string;
  /** For a field that is alone in its section, whose title already says what it is. */
  hideLabel?: boolean;
  /** Says it in the label. Where everything is optional there is no need to repeat it. */
  isOptional?: boolean;
  name: NoteText;
  readOnly?: boolean;
  /** What to say if it is empty. Without it, the field may be empty. */
  requiredText?: string;
  /** The lines that are seen at first: the field grows with the text. One is for short answers. */
  rows?: number;
}

/** One of the texts of a note. */
const NoteTextField: React.FC<NoteTextFieldProps> = ({
  helperText,
  hideLabel,
  isOptional,
  name,
  readOnly,
  requiredText,
  rows = 2,
}) => {
  const { t } = useTranslation();
  const label = useNoteLabels().texts[name];
  const { formState, register } = useFormContext<AttentionFormValues>();
  const notice = formState.errors.texts?.[name]?.message;

  return (
    <TextArea
      className={classNames(styles.text, { [styles.short]: rows === 1 })}
      helperText={helperText}
      hideLabel={hideLabel}
      id={`emergency-note-${name}`}
      invalid={Boolean(notice)}
      invalidText={notice}
      labelText={
        isOptional
          ? t('optionalField', '{{field}} (opcional)', { field: label, interpolation: { escapeValue: false } })
          : label
      }
      readOnly={readOnly}
      rows={rows}
      style={{ '--note-rows': rows } as React.CSSProperties}
      {...register(`texts.${name}`, {
        validate: (text) => !requiredText || Boolean(text.trim()) || requiredText,
      })}
    />
  );
};

export default NoteTextField;
