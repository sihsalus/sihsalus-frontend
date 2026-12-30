import { Accordion, AccordionItem } from '@carbon/react';
import { formatDatetime, parseDate } from '@openmrs/esm-framework';
import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { type AttentionNote, formatDiagnosis, noteTexts } from './attention-note';
import styles from './previous-notes.scss';
import { useNoteLabels } from './useNoteLabels';

/** What has been written in this visit, to read it while writing the evolution. */
const PreviousNotes: React.FC<{ notes: Array<AttentionNote> }> = ({ notes }) => {
  const { t } = useTranslation();
  const labels = useNoteLabels();
  const titleId = useId();

  const getDetails = ({ condition, diagnoses, texts }: AttentionNote) => [
    ...noteTexts.map((name) => ({
      label: labels.texts[name],
      values: [
        texts[name],
        ...(name === 'diagnoses' ? diagnoses : []).map(
          (diagnosis) => `${formatDiagnosis(diagnosis)} (${labels.diagnosisTypes[diagnosis.type]})`,
        ),
      ],
    })),
    { label: labels.exitCondition, values: [labels.exitConditions[condition]] },
  ];

  return (
    <section aria-labelledby={titleId}>
      <h2 className={styles.title} id={titleId}>
        {t('previousNotes', 'Notas anteriores')}
      </h2>
      <Accordion>
        {notes.map((note) => (
          <AccordionItem
            key={note.uuid}
            title={[formatDatetime(parseDate(note.datetime)), ...note.authors].join(' · ')}
          >
            <dl className={styles.details}>
              {getDetails(note)
                .map(({ label, values }) => ({ label, values: values.filter(Boolean) }))
                .filter(({ values }) => values.length > 0)
                .map(({ label, values }) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    {values.map((value) => (
                      <dd key={value}>{value}</dd>
                    ))}
                  </div>
                ))}
            </dl>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
};

export default PreviousNotes;
