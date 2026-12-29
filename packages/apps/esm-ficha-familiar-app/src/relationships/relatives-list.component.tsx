import { age, formatDate, parseDate, useConfig } from '@openmrs/esm-framework';
import { type ListColumn, ListPage, RowNote, useLocalPages } from '@openmrs/esm-patient-common-lib';
import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { AddRelationshipButton, RelationshipActions } from '../components/relationship-actions.component';
import RelativeNameCell from '../components/relative-name-cell.component';
import type { ConfigObject } from '../config-schema';
import {
  type Relative,
  useCodedAnswers,
  usePatientRelationships,
} from '../family-partner-history/relationships.resource';
import { isFamilyRelationship, sortByConsanguinityDegree } from '../utils';

/** A birth date is a day of the calendar: it is the recorded one in every time zone. */
function getCalendarDay(birthdate: string | null): Date | null {
  const dateOnly = birthdate?.split('T')[0];
  if (!dateOnly || !/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) {
    return null;
  }

  const date = parseDate(dateOnly);
  const [year, month, day] = dateOnly.split('-').map(Number);
  return date.getFullYear() === year && date.getMonth() + 1 === month && date.getDate() === day ? date : null;
}

const RelativeAge: React.FC<{ relative: Relative }> = ({ relative }) => {
  const { t } = useTranslation();
  const birthday = getCalendarDay(relative.birthdate);
  // The server says how old somebody was when they died.
  const years = relative.age === null ? '—' : t('years', '{{count}} years', { count: relative.age });

  return (
    <>
      {birthday && !relative.dead ? age(birthday) : years}
      <RowNote>
        {birthday
          ? t('bornOn', 'Born on {{date}}', {
              date: formatDate(birthday, { mode: 'wide', noToday: true, time: false }),
              interpolation: { escapeValue: false },
            })
          : t('dateOfBirthUnavailable', 'Date of birth not available')}
        {birthday && relative.birthdateEstimated ? ` (${t('dateOfBirthEstimated', 'estimated')})` : null}
      </RowNote>
    </>
  );
};

/** Whether the relative is alive, and what their own clinical record says that matters to the family. */
const RelativeHealth: React.FC<{ relative: Relative }> = ({ relative }) => {
  const { t } = useTranslation();
  const { concepts } = useConfig<ConfigObject>();
  const { causeOfDeath, dead, patientUuid } = relative;
  const recorded = useCodedAnswers(
    dead && !causeOfDeath ? patientUuid : null,
    concepts.probableCauseOfDeathConceptUuid,
  );
  const diseases = useCodedAnswers(patientUuid, concepts.problemListConceptUuid);
  const diedOf = causeOfDeath ?? recorded.answers.join(', ');
  const isIncomplete = Boolean(recorded.error ?? diseases.error);

  return (
    <>
      {dead ? t('dead', 'Dead') : t('alive', 'Alive')}
      {diedOf ? (
        <RowNote>
          {t('causeOfDeath', 'Cause of death')}: {diedOf}
        </RowNote>
      ) : null}
      {diseases.answers.length ? (
        <RowNote>
          {t('chronicDisease', 'Chronic disease')}: {diseases.answers.join(', ')}
        </RowNote>
      ) : null}
      {isIncomplete ? <RowNote>{t('healthNotLoaded', 'Their health data could not be read')}</RowNote> : null}
    </>
  );
};

interface RelativesListProps {
  addText: string;
  emptyText: string;
  /** Whether the list has the family of the patient, or everybody else who is related to them. */
  isFamily: boolean;
  patientUuid: string;
  title: string;
}

/** The people who are related to a patient. */
const RelativesList: React.FC<RelativesListProps> = ({ addText, emptyText, isFamily, patientUuid, title }) => {
  const { t } = useTranslation();
  const { familyRelationshipsTypeList } = useConfig<ConfigObject>();
  const { error, isLoading, refresh, relatives } = usePatientRelationships(patientUuid);

  const listed = useMemo(() => {
    const familyTypes = new Set(familyRelationshipsTypeList.map(({ uuid }) => uuid));
    const chosen = relatives?.filter((relative) => isFamilyRelationship(relative, familyTypes) === isFamily);
    return chosen && isFamily ? sortByConsanguinityDegree(chosen) : chosen;
  }, [familyRelationshipsTypeList, isFamily, relatives]);
  const pages = useLocalPages(listed, '');

  const columns: Array<ListColumn<Relative>> = [
    {
      header: t('name', 'Name'),
      key: 'name',
      render: (relative) => <RelativeNameCell {...relative} />,
      text: 'long',
    },
    {
      header: t('relationToPatient', 'Relationship with the patient'),
      key: 'relationship',
      render: ({ consanguinityDegree, endDate, relationshipType }) => (
        <>
          {relationshipType}
          {isFamily ? (
            <RowNote>
              {consanguinityDegree >= 1
                ? t('consanguinity', 'Consanguinity: {{degree}}°', { degree: consanguinityDegree })
                : t('noConsanguinity', 'No consanguinity')}
            </RowNote>
          ) : null}
          {endDate ? (
            <RowNote>
              {t('endedOn', 'Until {{date}}', {
                date: formatDate(parseDate(endDate), { noToday: true, time: false }),
                interpolation: { escapeValue: false },
              })}
            </RowNote>
          ) : null}
        </>
      ),
    },
    { header: t('age', 'Age'), key: 'age', render: (relative) => <RelativeAge relative={relative} /> },
    { header: t('health', 'Health'), key: 'health', render: (relative) => <RelativeHealth relative={relative} /> },
  ];

  return (
    <ListPage
      {...pages}
      actions={
        <AddRelationshipButton
          form={isFamily ? 'family-relationship-form' : 'other-relationship-form'}
          patientUuid={patientUuid}
        >
          {addText}
        </AddRelationshipButton>
      }
      columns={columns}
      emptyText={emptyText}
      error={relatives ? undefined : error}
      isLoading={isLoading}
      onRefresh={() => refresh()}
      renderActions={({ name, relationshipType, uuid }) => (
        <RelationshipActions
          name={name}
          patientUuid={patientUuid}
          relationshipType={relationshipType}
          relationshipUuid={uuid}
        />
      )}
      title={title}
    />
  );
};

export default RelativesList;
