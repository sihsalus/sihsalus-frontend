import {
  getCoreTranslation,
  getUserFacingErrorMessage,
  showSnackbar,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import { FieldGrid, FormLayout, type FormNotice, SaveButtons, TextField } from '@openmrs/esm-patient-common-lib';
import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  type BedTag,
  isNameTaken,
  nameLength,
  removeBedTag,
  saveBedTag,
  useBedTags,
  useRefreshBeds,
  useWards,
  type Ward,
} from '../beds.resource';
import { FormPanel } from '../form-panel/form-panel.component';
import { RemovalSection } from '../removal/removal-section.component';

export interface BedTagFormProps {
  /** The tag to change. Without it, the form adds a new one. */
  tagUuid?: string;
}

interface BedTagEditorProps extends Pick<Workspace2DefinitionProps, 'closeWorkspace'> {
  bedCount: number;
  onDirtyChange: (isDirty: boolean) => void;
  readTagsAgain: () => Promise<Array<BedTag>>;
  readWardsAgain: () => Promise<Array<Ward>>;
  tag?: BedTag;
}

const BedTagEditor: React.FC<BedTagEditorProps> = ({
  bedCount,
  closeWorkspace,
  onDirtyChange,
  readTagsAgain,
  readWardsAgain,
  tag,
}) => {
  const { t } = useTranslation();
  const refresh = useRefreshBeds();
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const {
    control,
    formState: { isDirty, isSubmitting },
    handleSubmit,
    setError,
  } = useForm({ defaultValues: { name: tag?.name ?? '' } });

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  const save = async (values: { name: string }) => {
    const name = values.name.trim();
    setNotice(null);
    try {
      if (isNameTaken(await readTagsAgain(), name, tag?.uuid)) {
        setError('name', { message: t('nameTaken', 'This name is already in use') }, { shouldFocus: true });
        return;
      }
      await saveBedTag(name, tag?.uuid);
    } catch (refusal) {
      setNotice({
        reason: getUserFacingErrorMessage(refusal, getCoreTranslation('tryAgain')),
        title: t('bedTagNotSaved', 'The tag could not be saved'),
      });
      return;
    }
    showSnackbar({ kind: 'success', subtitle: name, title: t('bedTagSaved', 'Bed tag saved') });
    closeWorkspace({ discardUnsavedChanges: true });
    refresh();
  };

  const removeThisTag = async () => {
    await removeBedTag(tag.uuid, await readWardsAgain());
    showSnackbar({ kind: 'success', subtitle: tag.name, title: t('bedTagRemoved', 'Bed tag removed') });
    closeWorkspace({ discardUnsavedChanges: true });
    refresh();
  };

  return (
    <FormLayout
      buttons={<SaveButtons isSaving={isSubmitting} onCancel={() => closeWorkspace()} />}
      notice={notice}
      onSubmit={handleSubmit(save)}
    >
      <FieldGrid>
        <TextField
          control={control}
          helperText={tag ? undefined : t('bedTagNameHelp', 'For example, With oxygen')}
          label={t('name', 'Name')}
          maxLength={nameLength}
          name="name"
          rules={{ validate: (name: string) => Boolean(name.trim()) || t('required', 'Required') }}
        />
      </FieldGrid>
      {tag ? (
        <RemovalSection
          explanation={
            bedCount
              ? t('removeBedTagFromBeds', '{{count}} beds will lose it.', { count: bedCount })
              : t('removeBedTagUnused', 'No bed has it.')
          }
          onRemove={removeThisTag}
          title={t('removeBedTagNamed', 'Remove the tag {{name}}?', {
            interpolation: { escapeValue: false },
            name: tag.name,
          })}
        >
          {t('removeBedTag', 'Remove tag')}
        </RemovalSection>
      ) : null}
    </FormLayout>
  );
};

/** Adds a tag for the beds, or changes it. */
const BedTagForm: React.FC<Workspace2DefinitionProps<BedTagFormProps>> = ({ closeWorkspace, workspaceProps }) => {
  const { t } = useTranslation();
  const { tagUuid } = workspaceProps ?? {};
  const { data: tags, error: tagsFailure, readAgain: readTagsAgain } = useBedTags();
  const { data: wards, error: wardsFailure, readAgain: readWardsAgain } = useWards();
  const tag = tags?.find(({ uuid }) => uuid === tagUuid);
  const beds = (wards ?? []).flatMap((ward) => ward.beds);

  return (
    <FormPanel
      closeWorkspace={closeWorkspace}
      error={tagsFailure ?? wardsFailure}
      isGone={Boolean(tagUuid && tags && !tag)}
      isLoading={!tags || !wards}
      title={tagUuid ? t('editBedTag', 'Edit bed tag') : t('addBedTag', 'Add bed tag')}
    >
      {(onDirtyChange) => (
        <BedTagEditor
          bedCount={beds.filter((bed) => bed.tags.some(({ uuid }) => uuid === tagUuid)).length}
          closeWorkspace={closeWorkspace}
          onDirtyChange={onDirtyChange}
          readTagsAgain={readTagsAgain}
          readWardsAgain={readWardsAgain}
          tag={tag}
        />
      )}
    </FormPanel>
  );
};

export default BedTagForm;
