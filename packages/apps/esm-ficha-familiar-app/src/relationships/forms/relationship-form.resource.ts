import {
  getUserFacingErrorMessage,
  showSnackbar,
  useConfig,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import type { FieldOption, FormNotice, PickerOption } from '@openmrs/esm-patient-common-lib';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from '../../config-schema';
import {
  getRelationshipRetryPersonUuid,
  type NewPerson,
  type NewRelationship,
  RelationshipSaveError,
  type SavedRelationship,
} from '../relationship.resources';
import type { RelationshipOption } from '../relationship-options';

export interface RelationshipFormValues {
  address: string;
  birthdate: Date | null;
  endDate: Date | null;
  familyName: string;
  familyName2: string;
  gender: '' | NewPerson['gender'];
  givenName: string;
  isBirthdateKnown: 'no' | 'yes';
  maritalStatus: string;
  middleName: string;
  mode: NewRelationship['mode'];
  months: string;
  person: PickerOption | null;
  phoneNumber: string;
  /** The value of a `RelationshipOption`. */
  relationship: string;
  startDate: Date | null;
  years: string;
}

export const getEmptyValues = (): RelationshipFormValues => ({
  address: '',
  birthdate: null,
  endDate: null,
  familyName: '',
  familyName2: '',
  gender: '',
  givenName: '',
  isBirthdateKnown: 'yes',
  maritalStatus: '',
  middleName: '',
  mode: 'search',
  months: '',
  person: null,
  phoneNumber: '',
  relationship: '',
  startDate: null,
  years: '',
});

/** The answers that a question of these forms accepts. */
export const getAnswers = ({ contactListConceptMap }: ConfigObject, question: string): Array<FieldOption> =>
  Object.entries(contactListConceptMap[question]?.answers ?? {}).map(([value, label]) => ({ label, value }));

/** What was written, as the server needs it. */
export function getRelationship(
  values: RelationshipFormValues,
  options: Array<RelationshipOption>,
  patientUuid: string,
  createdPersonUuid?: string,
): NewRelationship {
  const { direction, typeUuid } = options.find(({ value }) => value === values.relationship) ?? {};
  const isKnown = values.isBirthdateKnown === 'yes';

  return {
    endDate: values.endDate,
    mode: values.mode,
    personA: patientUuid,
    personB: values.mode === 'search' ? values.person?.uuid : createdPersonUuid,
    personBInfo:
      values.mode === 'create'
        ? {
            address: values.address,
            birthdate: isKnown
              ? values.birthdate
              : dayjs()
                  .subtract(Number(values.years) || 0, 'year')
                  .subtract(Number(values.months) || 0, 'month')
                  .toDate(),
            birthdateEstimated: !isKnown,
            familyName: values.familyName,
            familyName2: values.familyName2,
            gender: values.gender || undefined,
            givenName: values.givenName,
            maritalStatus: values.maritalStatus || undefined,
            middleName: values.middleName,
            phoneNumber: values.phoneNumber,
          }
        : undefined,
    relationshipDirection: direction,
    relationshipType: typeUuid,
    startDate: values.startDate,
  };
}

/** What every form that adds a relationship does when it is saved. */
export function useRelationshipSaving(closeWorkspace: Workspace2DefinitionProps['closeWorkspace']) {
  const { t } = useTranslation();
  const config = useConfig<ConfigObject>();
  const [createdPersonUuid, setCreatedPersonUuid] = useState<string>();
  const [notice, setNotice] = useState<FormNotice | null>(null);

  const save = async (send: (config: ConfigObject) => Promise<SavedRelationship>, name: string) => {
    setNotice(null);
    let saved: SavedRelationship;
    try {
      saved = await send(config);
    } catch (refusal) {
      const personUuid = getRelationshipRetryPersonUuid(refusal);
      if (personUuid) {
        setCreatedPersonUuid(personUuid);
      }
      setNotice({
        reason: getUserFacingErrorMessage(
          refusal instanceof RelationshipSaveError ? refusal.originalError : refusal,
          t('checkAndTryAgain', 'Check the data and try again.'),
        ),
        title: personUuid
          ? t('relationshipFailedPersonCreated', 'The person was registered, but not the relationship')
          : t('relationshipNotSaved', 'The relationship could not be saved'),
      });
      return;
    }

    showSnackbar(
      saved.areAttributesSaved
        ? { kind: 'success', subtitle: name, title: t('relationshipSaved', 'Relationship saved') }
        : {
            kind: 'warning',
            subtitle: t('attributesNotSaved', 'Part of what was written about {{name}} could not be saved.', {
              interpolation: { escapeValue: false },
              name,
            }),
            title: t('relationshipSaved', 'Relationship saved'),
          },
    );
    closeWorkspace({ discardUnsavedChanges: true });
  };

  return { createdPersonUuid, notice, save };
}
