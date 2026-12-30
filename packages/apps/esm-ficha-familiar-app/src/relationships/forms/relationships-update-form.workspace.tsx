import { getUserFacingErrorMessage, showSnackbar } from '@openmrs/esm-framework';
import {
  FieldGrid,
  FormLayout,
  type FormNotice,
  FormPanel,
  FormSection,
  SaveButtons,
  SelectField,
  withCurrent,
} from '@openmrs/esm-patient-common-lib';
import React, { useEffect, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import useRelationship, { type RelatedPerson, type StoredRelationship } from '../../hooks/useRelationship';
import useRelationshipTypes from '../../hooks/useRelationshipTypes';
import type { RelationShipType } from '../../types';
import { type FichaFamiliarWorkspaceComponentProps, getPatientUuid } from '../../workspace-utils';
import { type RelationshipDirection, updateRelationship } from '../relationship.resources';
import { useRelationshipOptions } from '../relationship-options';
import { PeriodFields, type PeriodValues } from './relationship-section.component';

interface RelationshipUpdateEditorProps extends Pick<FichaFamiliarWorkspaceComponentProps, 'closeWorkspace'> {
  direction: RelationshipDirection;
  onDirtyChange: (isDirty: boolean) => void;
  relationship: StoredRelationship;
  relative: RelatedPerson;
  types: Array<RelationShipType>;
}

interface RelationshipUpdateValues extends PeriodValues {
  relationship: string;
}

const toDate = (date: string | null) => (date ? new Date(date) : null);

const RelationshipUpdateEditor: React.FC<RelationshipUpdateEditorProps> = ({
  closeWorkspace,
  direction,
  onDirtyChange,
  relationship,
  relative,
  types,
}) => {
  const { t } = useTranslation();
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const { relationshipType } = relationship;
  const form = useForm<RelationshipUpdateValues>({
    defaultValues: {
      endDate: toDate(relationship.endDate),
      relationship: `${relationshipType.uuid}:${direction}`,
      startDate: toDate(relationship.startDate),
    },
  });
  const { isDirty, isSubmitting } = form.formState;
  const options = useRelationshipOptions(types, direction);

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  const save = async ({ endDate, relationship: chosen, startDate }: RelationshipUpdateValues) => {
    setNotice(null);
    try {
      await updateRelationship(relationship.uuid, {
        endDate,
        relationshipType: options.find(({ value }) => value === chosen)?.typeUuid ?? relationshipType.uuid,
        startDate,
      });
    } catch (refusal) {
      setNotice({
        reason: getUserFacingErrorMessage(refusal, t('checkAndTryAgain', 'Check the data and try again.')),
        title: t('relationshipNotSaved', 'The relationship could not be saved'),
      });
      return;
    }
    showSnackbar({ kind: 'success', subtitle: relative.display, title: t('relationshipSaved', 'Relationship saved') });
    closeWorkspace({ discardUnsavedChanges: true });
  };

  return (
    <FormProvider {...form}>
      <FormLayout
        buttons={<SaveButtons isSaving={isSubmitting} onCancel={() => closeWorkspace()} />}
        notice={notice}
        onSubmit={form.handleSubmit(save)}
      >
        <FormSection
          description={
            typeof relative.age === 'number' ? t('years', '{{count}} years', { count: relative.age }) : undefined
          }
          title={relative.display}
        >
          <FieldGrid>
            <SelectField
              control={form.control}
              emptyText={null}
              label={t('relationToPatient', 'Relationship with the patient')}
              name="relationship"
              options={withCurrent(options, relationshipType[direction], `${relationshipType.uuid}:${direction}`)}
            />
            <PeriodFields />
          </FieldGrid>
        </FormSection>
      </FormLayout>
    </FormProvider>
  );
};

/** Corrects what somebody is to the patient, and since when or until when. */
const RelationshipUpdateForm: React.FC<FichaFamiliarWorkspaceComponentProps> = ({
  closeWorkspace,
  groupProps,
  workspaceProps,
}) => {
  const { t } = useTranslation();
  const { error, relationship } = useRelationship(workspaceProps?.relationShipUuid);
  const { error: typesError, relationshipTypes } = useRelationshipTypes();
  const isPatientA = relationship?.personA.uuid === getPatientUuid({ groupProps, workspaceProps });

  return (
    <FormPanel
      closeWorkspace={closeWorkspace}
      error={error ?? typesError}
      isLoading={!relationship || !relationshipTypes}
      title={t('relationshipUpdateFormTitle', 'Edit relationship')}
    >
      {(onDirtyChange) => (
        <RelationshipUpdateEditor
          closeWorkspace={closeWorkspace}
          direction={isPatientA ? 'bIsToA' : 'aIsToB'}
          onDirtyChange={onDirtyChange}
          relationship={relationship}
          relative={isPatientA ? relationship.personB : relationship.personA}
          types={relationshipTypes}
        />
      )}
    </FormPanel>
  );
};

export default RelationshipUpdateForm;
