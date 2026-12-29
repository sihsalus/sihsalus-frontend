import { useConfig } from '@openmrs/esm-framework';
import { FormLayout, FormPanel, SaveButtons } from '@openmrs/esm-patient-common-lib';
import React, { useEffect, useMemo } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from '../../config-schema';
import { usePatientRelationships } from '../../family-partner-history/relationships.resource';
import useRelationshipTypes from '../../hooks/useRelationshipTypes';
import { isFamilyRelationship } from '../../utils';
import { type FichaFamiliarWorkspaceComponentProps, getPatientUuid } from '../../workspace-utils';
import { saveRelationship } from '../relationship.resources';
import { type RelationshipOption, useRelationshipOptions } from '../relationship-options';
import { PersonSection } from './person-section.component';
import {
  getEmptyValues,
  getRelationship,
  type RelationshipFormValues,
  useRelationshipSaving,
} from './relationship-form.resource';
import { RelationshipSection } from './relationship-section.component';

interface RelationshipEditorProps extends Pick<FichaFamiliarWorkspaceComponentProps, 'closeWorkspace'> {
  asksPeriod: boolean;
  onDirtyChange: (isDirty: boolean) => void;
  options: Array<RelationshipOption>;
  patientUuid: string;
}

const RelationshipEditor: React.FC<RelationshipEditorProps> = ({
  asksPeriod,
  closeWorkspace,
  onDirtyChange,
  options,
  patientUuid,
}) => {
  const { createdPersonUuid, notice, save } = useRelationshipSaving(closeWorkspace);
  const { relatives } = usePatientRelationships(patientUuid);
  const form = useForm<RelationshipFormValues>({ defaultValues: getEmptyValues() });
  const { isDirty, isSubmitting } = form.formState;

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  const submit = (values: RelationshipFormValues) =>
    save(
      (config) => saveRelationship(getRelationship(values, options, patientUuid, createdPersonUuid), config),
      values.mode === 'search' ? values.person.name : `${values.givenName} ${values.familyName}`,
    );

  return (
    <FormProvider {...form}>
      <FormLayout
        buttons={<SaveButtons isSaving={isSubmitting} onCancel={() => closeWorkspace()} />}
        notice={notice}
        onSubmit={form.handleSubmit(submit)}
      >
        <RelationshipSection asksPeriod={asksPeriod} options={options} relatives={relatives} />
        <PersonSection isPersonCreated={Boolean(createdPersonUuid)} patientUuid={patientUuid} />
      </FormLayout>
    </FormProvider>
  );
};

interface RelationshipFormProps extends FichaFamiliarWorkspaceComponentProps {
  /** Whether it adds somebody of the family, or anybody else. */
  isFamily: boolean;
  title: string;
}

const RelationshipForm: React.FC<RelationshipFormProps> = ({
  closeWorkspace,
  groupProps,
  isFamily,
  title,
  workspaceProps,
}) => {
  const { familyRelationshipsTypeList } = useConfig<ConfigObject>();
  const { error, relationshipTypes } = useRelationshipTypes();

  const types = useMemo(() => {
    const familyTypes = new Set(familyRelationshipsTypeList.map(({ uuid }) => uuid));
    return relationshipTypes?.filter(
      ({ uuid, weight }) =>
        isFamilyRelationship({ consanguinityDegree: weight ?? 0, relationshipTypeUUID: uuid }, familyTypes) ===
        isFamily,
    );
  }, [familyRelationshipsTypeList, isFamily, relationshipTypes]);
  const options = useRelationshipOptions(types);

  return (
    <FormPanel closeWorkspace={closeWorkspace} error={error} isLoading={!relationshipTypes} title={title}>
      {(onDirtyChange) => (
        <RelationshipEditor
          asksPeriod={!isFamily}
          closeWorkspace={closeWorkspace}
          onDirtyChange={onDirtyChange}
          options={options}
          patientUuid={getPatientUuid({ groupProps, workspaceProps })}
        />
      )}
    </FormPanel>
  );
};

/** Adds somebody to the family of the patient. */
export const FamilyRelationshipForm: React.FC<FichaFamiliarWorkspaceComponentProps> = (props) => {
  const { t } = useTranslation();
  return <RelationshipForm {...props} isFamily title={t('addRelative', 'Add relative')} />;
};

/** Adds somebody who is related to the patient without being of their family. */
export const OtherRelationshipForm: React.FC<FichaFamiliarWorkspaceComponentProps> = (props) => {
  const { t } = useTranslation();
  return <RelationshipForm {...props} isFamily={false} title={t('addRelationship', 'Add relationship')} />;
};
