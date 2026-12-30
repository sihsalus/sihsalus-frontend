import { useConfig } from '@openmrs/esm-framework';
import {
  CheckboxListField,
  ChoiceField,
  FieldGrid,
  FormLayout,
  FormPanel,
  FormSection,
  InlineNotice,
  SaveButtons,
  SelectField,
} from '@openmrs/esm-patient-common-lib';
import React, { useEffect, useMemo } from 'react';
import { FormProvider, useForm, useFormContext, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { ConfigObject } from '../config-schema';
import { usePatientRelationships } from '../family-partner-history/relationships.resource';
import { usePersonAttributeTypes } from '../hooks/usePersonAttributeTypes';
import useRelationshipTypes from '../hooks/useRelationshipTypes';
import { PersonSection } from '../relationships/forms/person-section.component';
import {
  getAnswers,
  getEmptyValues,
  getRelationship,
  type RelationshipFormValues,
  useRelationshipSaving,
} from '../relationships/forms/relationship-form.resource';
import { RelationshipSection } from '../relationships/forms/relationship-section.component';
import { type RelationshipOption, useRelationshipOptions } from '../relationships/relationship-options';
import { type FichaFamiliarWorkspaceComponentProps, getPatientUuid } from '../workspace-utils';
import {
  BOOLEAN_NO,
  BOOLEAN_YES,
  getViolenceOutcome,
  IPV_OUTCOME_POSITIVE,
  saveContact,
} from './contact-list.resource';

interface ContactFormValues extends RelationshipFormValues {
  baselineStatus: string;
  dataConsent: Array<string>;
  livingWithClient: string;
  physicalAssault: string;
  preferedPNSAproach: string;
  sexualAssault: string;
  threatened: string;
}

const violenceQuestions = ['physicalAssault', 'threatened', 'sexualAssault'] as const;

/** Whether the contact has hurt the patient. Only the outcome is kept, and not each answer. */
const ViolenceSection: React.FC = () => {
  const { t } = useTranslation();
  const { control } = useFormContext<ContactFormValues>();
  const answers = useWatch({ control, name: violenceQuestions });
  const labels = {
    physicalAssault: t('physicalAssault', 'Has this person ever hit, kicked, slapped or physically hurt you?'),
    sexualAssault: t(
      'sexualAssault',
      'Has this person ever forced you to do something sexual that made you uncomfortable?',
    ),
    threatened: t('threatened', 'Has this person ever threatened to hurt you?'),
  };

  return (
    <FormSection
      description={t('violenceQuestionsHelp', 'Ask the patient, in private. Only the outcome is kept.')}
      title={t('ipvOutcome', 'Partner violence')}
    >
      {violenceQuestions.map((question) => (
        <ChoiceField
          control={control}
          key={question}
          label={labels[question]}
          name={question}
          options={[
            { label: t('yes', 'Yes'), value: BOOLEAN_YES },
            { label: t('no', 'No'), value: BOOLEAN_NO },
          ]}
        />
      ))}
      {getViolenceOutcome(answers) === IPV_OUTCOME_POSITIVE ? (
        <InlineNotice
          kind="warning"
          subtitle={t('violenceDetectedHelp', 'It will be kept with the data of this contact.')}
          title={t('violenceDetected', 'The answers point to partner violence')}
        />
      ) : null}
    </FormSection>
  );
};

interface NewContactFieldsProps {
  attributeTypes: ReadonlySet<string>;
  options: Array<RelationshipOption>;
}

/** What is asked about somebody new. What the server cannot keep is not asked. */
const NewContactFields: React.FC<NewContactFieldsProps> = ({ attributeTypes, options }) => {
  const { t } = useTranslation();
  const config = useConfig<ConfigObject>();
  const { control } = useFormContext<ContactFormValues>();
  const relationship = useWatch({ control, name: 'relationship' });
  const typeUuid = options.find(({ value }) => value === relationship)?.typeUuid;
  const isPartner = config.pnsRelationships.some(({ sexual, uuid }) => sexual && uuid === typeUuid);
  const types = config.contactPersonAttributesUuid;
  const fields = [
    {
      label: t('livingWithClientOptional', 'Lives with the patient? (optional)'),
      name: 'livingWithClient' as const,
      question: config.concepts.livingWithPatientConceptUuid,
      type: types.livingWithContact,
    },
    {
      label: t('baselineStatusOptional', 'HIV status (optional)'),
      name: 'baselineStatus' as const,
      question: config.concepts.partnerHivStatusConceptUuid,
      type: types.baselineHIVStatus,
    },
    {
      label: t('preferedPNSAproachOptional', 'How to notify them (optional)'),
      name: 'preferedPNSAproach' as const,
      question: config.concepts.pnsApproachConceptUuid,
      type: types.preferedPnsAproach,
    },
  ].filter(({ type }) => attributeTypes.has(type));

  return (
    <>
      {fields.length ? (
        <FormSection title={t('baselineInformation', 'About this contact')}>
          <FieldGrid>
            {fields.map(({ label, name, question }) => (
              <SelectField
                control={control}
                key={name}
                label={label}
                name={name}
                options={getAnswers(config, question)}
              />
            ))}
          </FieldGrid>
        </FormSection>
      ) : null}
      {isPartner && attributeTypes.has(types.contactipvOutcome) ? <ViolenceSection /> : null}
    </>
  );
};

const ConsentSection: React.FC = () => {
  const { t } = useTranslation();
  const { control } = useFormContext<ContactFormValues>();

  return (
    <FormSection
      description={t(
        'privacyNoticeSubtitle',
        'These are sensitive data (Ley N.° 29733): register them only when the person agrees.',
      )}
      title={t('dataConsent', 'Use of their data')}
    >
      <CheckboxListField
        control={control}
        label={t('dataConsentQuestion', 'Consent')}
        name="dataConsent"
        options={[
          {
            label: t('dataConsentLabel', 'The person agrees that their health data are registered and used for care.'),
            value: 'yes',
          },
        ]}
        rules={{
          validate: (consent: Array<string>) =>
            consent.length > 0 || t('dataConsentRequired', 'Without this consent the contact cannot be registered'),
        }}
      />
    </FormSection>
  );
};

interface ContactEditorProps
  extends NewContactFieldsProps,
    Pick<FichaFamiliarWorkspaceComponentProps, 'closeWorkspace'> {
  onDirtyChange: (isDirty: boolean) => void;
  patientUuid: string;
}

const ContactEditor: React.FC<ContactEditorProps> = ({
  attributeTypes,
  closeWorkspace,
  onDirtyChange,
  options,
  patientUuid,
}) => {
  const { createdPersonUuid, notice, save } = useRelationshipSaving(closeWorkspace);
  const { relatives } = usePatientRelationships(patientUuid);
  const form = useForm<ContactFormValues>({
    defaultValues: {
      ...getEmptyValues(),
      baselineStatus: '',
      dataConsent: [],
      livingWithClient: '',
      physicalAssault: '',
      preferedPNSAproach: '',
      sexualAssault: '',
      threatened: '',
    },
  });
  const { isDirty, isSubmitting } = form.formState;
  const mode = useWatch({ control: form.control, name: 'mode' });

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  const submit = (values: ContactFormValues) => {
    const isNew = values.mode === 'create';

    return save(
      (config) => {
        const relationship = getRelationship(values, options, patientUuid, createdPersonUuid);
        const isPartner = config.pnsRelationships.some(
          ({ sexual, uuid }) => sexual && uuid === relationship.relationshipType,
        );
        return saveContact(
          {
            ...relationship,
            // What was answered before choosing somebody already registered is no longer in sight.
            ...(isNew && {
              baselineStatus: values.baselineStatus,
              ipvOutcome: isPartner ? getViolenceOutcome(violenceQuestions.map((name) => values[name])) : undefined,
              livingWithClient: values.livingWithClient,
              preferedPNSAproach: values.preferedPNSAproach,
            }),
            dataConsent: values.dataConsent.length > 0,
          },
          config,
          attributeTypes,
        );
      },
      isNew ? `${values.givenName} ${values.familyName}` : values.person.name,
    );
  };

  return (
    <FormProvider {...form}>
      <FormLayout
        buttons={<SaveButtons isSaving={isSubmitting} onCancel={() => closeWorkspace()} />}
        notice={notice}
        onSubmit={form.handleSubmit(submit)}
      >
        {createdPersonUuid ? null : <ConsentSection />}
        <RelationshipSection asksPeriod options={options} relatives={relatives} />
        <PersonSection isPersonCreated={Boolean(createdPersonUuid)} patientUuid={patientUuid} />
        {mode === 'create' && !createdPersonUuid ? (
          <NewContactFields attributeTypes={attributeTypes} options={options} />
        ) : null}
      </FormLayout>
    </FormProvider>
  );
};

/** Registers a sexual contact of the patient, who may need care because of them. */
const ContactListForm: React.FC<FichaFamiliarWorkspaceComponentProps> = ({
  closeWorkspace,
  groupProps,
  workspaceProps,
}) => {
  const { t } = useTranslation();
  const { pnsRelationships } = useConfig<ConfigObject>();
  const { error: typesFailure, relationshipTypes } = useRelationshipTypes();
  const { attributeTypes, error: attributesFailure } = usePersonAttributeTypes();
  const types = useMemo(
    () => relationshipTypes?.filter(({ uuid }) => pnsRelationships.some((type) => type.uuid === uuid)),
    [pnsRelationships, relationshipTypes],
  );
  const options = useRelationshipOptions(types);

  return (
    <FormPanel
      closeWorkspace={closeWorkspace}
      error={typesFailure ?? attributesFailure}
      isLoading={!relationshipTypes || !attributeTypes}
      title={t('sexualContactForm', 'Add sexual contact')}
    >
      {(onDirtyChange) => (
        <ContactEditor
          attributeTypes={attributeTypes}
          closeWorkspace={closeWorkspace}
          onDirtyChange={onDirtyChange}
          options={options}
          patientUuid={getPatientUuid({ groupProps, workspaceProps })}
        />
      )}
    </FormPanel>
  );
};

export default ContactListForm;
