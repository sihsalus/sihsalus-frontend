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
  type BedType,
  isNameTaken,
  nameLength,
  removeBedType,
  saveBedType,
  shortNameLength,
  useBedTypes,
  useRefreshBeds,
  useWards,
} from '../beds.resource';
import { FormPanel } from '../form-panel/form-panel.component';
import { RemovalSection } from '../removal/removal-section.component';

export interface BedTypeFormProps {
  /** Receives what was saved, when another form asked for a new type. */
  onSave?: (type: BedType) => void;
  /** The type to change. Without it, the form adds a new one. */
  typeUuid?: string;
}

interface BedTypeEditorProps
  extends Pick<Workspace2DefinitionProps, 'closeWorkspace'>,
    Pick<BedTypeFormProps, 'onSave'> {
  bedCount: number;
  onDirtyChange: (isDirty: boolean) => void;
  readTypesAgain: () => Promise<Array<BedType>>;
  type?: BedType;
}

const BedTypeEditor: React.FC<BedTypeEditorProps> = ({
  bedCount,
  closeWorkspace,
  onDirtyChange,
  onSave,
  readTypesAgain,
  type,
}) => {
  const { t } = useTranslation();
  const refresh = useRefreshBeds();
  const [notice, setNotice] = useState<FormNotice | null>(null);
  const {
    control,
    formState: { isDirty, isSubmitting },
    handleSubmit,
    setError,
  } = useForm({
    defaultValues: {
      description: type?.description ?? '',
      displayName: type?.displayName ?? '',
      name: type?.name ?? '',
    },
  });
  const isFilled = (text: string) => Boolean(text.trim()) || t('required', 'Required');

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  const save = async (values: Omit<BedType, 'uuid'>) => {
    const name = values.name.trim();
    let saved: BedType;
    setNotice(null);
    try {
      // The server accepts it, but a bed takes its type by the name.
      if (isNameTaken(await readTypesAgain(), name, type?.uuid)) {
        setError('name', { message: t('nameTaken', 'This name is already in use') }, { shouldFocus: true });
        return;
      }
      saved = await saveBedType(
        { description: values.description.trim(), displayName: values.displayName.trim(), name },
        type?.uuid,
      );
      // The form that asked for it chooses it among the ones that there are now.
      await refresh();
    } catch (refusal) {
      setNotice({
        reason: getUserFacingErrorMessage(refusal, getCoreTranslation('tryAgain')),
        title: t('bedTypeNotSaved', 'The type could not be saved'),
      });
      return;
    }
    onSave?.(saved);
    showSnackbar({ kind: 'success', subtitle: name, title: t('bedTypeSaved', 'Bed type saved') });
    closeWorkspace({ discardUnsavedChanges: true });
  };

  const removeThisType = async () => {
    await removeBedType(type.uuid);
    showSnackbar({ kind: 'success', subtitle: type.name, title: t('bedTypeRemoved', 'Bed type removed') });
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
          helperText={type ? undefined : t('bedTypeNameHelp', 'For example, Standard bed')}
          label={t('name', 'Name')}
          maxLength={nameLength}
          name="name"
          rules={{ validate: isFilled }}
        />
        <TextField
          control={control}
          helperText={t('shortNameHelp', 'Up to {{max}} letters. The list of beds shows it.', { max: shortNameLength })}
          label={t('shortName', 'Short name')}
          maxLength={shortNameLength}
          name="displayName"
          rules={{ validate: isFilled }}
        />
        <TextField
          control={control}
          label={t('descriptionOptional', 'Description (optional)')}
          maxLength={nameLength}
          name="description"
        />
      </FieldGrid>
      {type ? (
        <RemovalSection
          explanation={t('removeBedTypeExplanation', 'It can no longer be chosen for a bed.')}
          obstacle={
            bedCount
              ? t('bedTypeInUse', 'It cannot be removed while {{count}} beds use it.', { count: bedCount })
              : undefined
          }
          onRemove={removeThisType}
          refusalReason={t('removeBedTypeRefused', 'A bed that was removed may have used it, and its record keeps it.')}
          title={t('removeBedTypeNamed', 'Remove the type {{name}}?', {
            interpolation: { escapeValue: false },
            name: type.name,
          })}
        >
          {t('removeBedType', 'Remove type')}
        </RemovalSection>
      ) : null}
    </FormLayout>
  );
};

/** Adds a type of bed, or changes it. */
const BedTypeForm: React.FC<Workspace2DefinitionProps<BedTypeFormProps>> = ({ closeWorkspace, workspaceProps }) => {
  const { t } = useTranslation();
  const { onSave, typeUuid } = workspaceProps ?? {};
  const { data: types, error: typesFailure, readAgain } = useBedTypes();
  const { data: wards, error: wardsFailure } = useWards();
  const type = types?.find(({ uuid }) => uuid === typeUuid);
  const beds = (wards ?? []).flatMap((ward) => ward.beds);

  return (
    <FormPanel
      closeWorkspace={closeWorkspace}
      error={typesFailure ?? wardsFailure}
      isGone={Boolean(typeUuid && types && !type)}
      isLoading={!types || !wards}
      title={typeUuid ? t('editBedType', 'Edit bed type') : t('addBedType', 'Add bed type')}
    >
      {(onDirtyChange) => (
        <BedTypeEditor
          bedCount={beds.filter((bed) => bed.type?.uuid === typeUuid).length}
          closeWorkspace={closeWorkspace}
          onDirtyChange={onDirtyChange}
          onSave={onSave}
          readTypesAgain={readAgain}
          type={type}
        />
      )}
    </FormPanel>
  );
};

export default BedTypeForm;
