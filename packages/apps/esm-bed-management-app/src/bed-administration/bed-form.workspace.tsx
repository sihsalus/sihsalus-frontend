import { Button } from '@carbon/react';
import {
  getCoreTranslation,
  getUserFacingErrorMessage,
  isDesktop,
  showSnackbar,
  useLayoutType,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import {
  CheckboxField,
  CheckboxListField,
  FieldGrid,
  FormLayout,
  type FormNotice,
  InlineNotice,
  SaveButtons,
  SelectField,
  TextField,
  WholeRow,
  withCurrent,
} from '@openmrs/esm-patient-common-lib';
import React, { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type BedTypeFormProps } from '../bed-type/bed-type-form.workspace';
import {
  type Bed,
  type BedTag,
  type BedType,
  bedNumberLength,
  findBed,
  getNextNumber,
  isNumberTaken,
  removeBed,
  saveBed,
  saveTagsOfBed,
  useBedTags,
  useBedTypes,
  useRefreshBeds,
  useWards,
  type Ward,
} from '../beds.resource';
import { FormPanel } from '../form-panel/form-panel.component';
import { RemovalSection } from '../removal/removal-section.component';
import { availableStatus, occupiedStatus, useBedStatuses } from './bed-status.component';

export interface BedFormProps {
  /** The bed to change. Without it, the form adds a new one. */
  bedUuid?: string;
  /** The ward where a new bed probably goes. */
  wardUuid?: string;
}

interface BedFormValues {
  keepsAdding: boolean;
  number: string;
  status: string;
  tagUuids: Array<string>;
  typeUuid: string;
  wardUuid: string;
}

interface BedEditorProps
  extends Pick<Workspace2DefinitionProps, 'closeWorkspace' | 'launchChildWorkspace'>,
    Pick<BedFormProps, 'wardUuid'> {
  bed?: Bed;
  onDirtyChange: (isDirty: boolean) => void;
  readWardsAgain: () => Promise<Array<Ward>>;
  tags: Array<BedTag>;
  types: Array<BedType>;
  wards: Array<Ward>;
}

const toOptions = (items: Array<{ name: string; uuid: string }>) =>
  items.map(({ name, uuid }) => ({ label: name, value: uuid }));

const BedEditor: React.FC<BedEditorProps> = ({
  bed,
  closeWorkspace,
  launchChildWorkspace,
  onDirtyChange,
  readWardsAgain,
  tags,
  types,
  wardUuid: proposedWardUuid,
  wards,
}) => {
  const { t } = useTranslation();
  const statuses = useBedStatuses();
  const refresh = useRefreshBeds();
  const buttonSize = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const [addedBeds, setAddedBeds] = useState(0);
  const [notice, setNotice] = useState<FormNotice | null>(null);
  // A new bed that was left without its tags must not be added again with the second attempt.
  const savedUuid = useRef(bed?.uuid);

  const proposeNumber = (wardUuid: string) => {
    const beds = wards.find(({ uuid }) => uuid === wardUuid)?.beds ?? [];
    return getNextNumber(beds.at(-1)?.number ?? '', beds);
  };
  const firstWardUuid = bed?.ward.uuid ?? proposedWardUuid ?? (wards.length === 1 ? wards[0].uuid : '');
  const {
    control,
    formState: { dirtyFields, isDirty, isSubmitting },
    handleSubmit,
    reset,
    resetField,
    setError,
    setFocus,
    setValue,
    watch,
  } = useForm<BedFormValues>({
    defaultValues: {
      keepsAdding: false,
      number: bed?.number ?? proposeNumber(firstWardUuid),
      status: bed?.status ?? availableStatus,
      tagUuids: bed?.tags.map(({ uuid }) => uuid) ?? [],
      typeUuid: bed?.type?.uuid ?? (types.length === 1 ? types[0].uuid : ''),
      wardUuid: firstWardUuid,
    },
  });
  const required = t('required', 'Required');
  const wardUuid = watch('wardUuid');
  const isFirstOfWard = !wards.find(({ uuid }) => uuid === wardUuid)?.beds.length;

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  useEffect(() => {
    if (addedBeds) {
      setFocus('number', { shouldSelect: true });
    }
  }, [addedBeds, setFocus]);

  const save = async (values: BedFormValues) => {
    const number = values.number.trim();
    let failedStep = t('bedNotSaved', 'The bed could not be saved');
    let ward: Ward;
    setNotice(null);
    try {
      const wardsNow = await readWardsAgain();
      const bedNow = findBed(wardsNow, savedUuid.current);
      if (bed && !bedNow) {
        // The panel already says that it is gone.
        return;
      }
      if (bedNow?.hasPatient && (dirtyFields.status || dirtyFields.wardUuid)) {
        resetField('status', { defaultValue: bedNow.status });
        resetField('wardUuid', { defaultValue: bedNow.ward.uuid });
        setNotice({
          reason: t(
            'justOccupiedReason',
            'Its ward and status can no longer change here. Check the rest and save again.',
          ),
          title: t('justOccupied', 'A patient was just assigned to this bed'),
        });
        return;
      }

      // What was not touched stays as it is now, even if somebody else changed it meanwhile.
      const chosenUuid = bedNow && !dirtyFields.wardUuid ? bedNow.ward.uuid : values.wardUuid;
      ward = wardsNow.find(({ uuid }) => uuid === chosenUuid);
      if (isNumberTaken(ward.beds, number, bedNow?.uuid)) {
        setError(
          'number',
          { message: t('bedNumberTaken', 'This ward already has a bed with this number') },
          { shouldFocus: true },
        );
        return;
      }

      savedUuid.current = await saveBed(
        {
          number,
          status: dirtyFields.status ? values.status : undefined,
          type: types.find(({ uuid }) => uuid === values.typeUuid) ?? bed?.type,
          ward,
        },
        bedNow,
      );
      failedStep = t('bedTagsNotSaved', 'The bed was saved, but not its tags');
      await saveTagsOfBed(savedUuid.current, values.tagUuids, bedNow?.tags ?? []);
    } catch (refusal) {
      setNotice({
        reason: getUserFacingErrorMessage(refusal, getCoreTranslation('tryAgain')),
        title: failedStep,
      });
      refresh();
      return;
    }

    showSnackbar({
      kind: 'success',
      subtitle: ward.name,
      title: t('bedSaved', 'Bed {{number}} saved', { interpolation: { escapeValue: false }, number }),
    });
    refresh();
    if (values.keepsAdding) {
      savedUuid.current = undefined;
      reset({ ...values, number: getNextNumber(number, ward.beds) });
      setAddedBeds((count) => count + 1);
    } else {
      closeWorkspace({ discardUnsavedChanges: true });
    }
  };

  const removeThisBed = async () => {
    await removeBed(bed.uuid);
    showSnackbar({
      kind: 'success',
      title: t('bedRemoved', 'Bed {{number}} removed', { interpolation: { escapeValue: false }, number: bed.number }),
    });
    closeWorkspace({ discardUnsavedChanges: true });
    refresh();
  };

  const addType = () =>
    launchChildWorkspace<BedTypeFormProps>('bed-type-form-workspace', {
      onSave: ({ uuid }) => setValue('typeUuid', uuid, { shouldDirty: true, shouldValidate: true }),
    });

  return (
    <FormLayout
      buttons={<SaveButtons isSaving={isSubmitting} onCancel={() => closeWorkspace()} />}
      notice={notice}
      onSubmit={handleSubmit(save)}
    >
      {bed?.hasPatient ? (
        <InlineNotice
          kind="info"
          subtitle={t('occupiedByPatientReason', 'Its ward and status change from Hospitalization.')}
          title={t('occupiedByPatient', 'There is a patient in this bed')}
        />
      ) : null}
      <FieldGrid>
        {bed?.hasPatient ? null : (
          <SelectField
            control={control}
            label={t('ward', 'Ward')}
            name="wardUuid"
            onValueChange={(chosenUuid) => {
              // A number that somebody typed stays.
              if (!bed && !dirtyFields.number) {
                resetField('number', { defaultValue: proposeNumber(chosenUuid) });
              }
            }}
            options={toOptions(wards)}
            rules={{ required }}
          />
        )}
        <TextField
          control={control}
          // The number of the other beds already shows how they are written.
          helperText={isFirstOfWard ? t('bedNumberHelp', 'For example, V-01') : undefined}
          label={t('bedNumber', 'Bed number')}
          maxLength={bedNumberLength}
          name="number"
          rules={{ validate: (number: string) => Boolean(number.trim()) || required }}
        />
        {types.length ? (
          <SelectField
            control={control}
            label={t('bedType', 'Bed type')}
            name="typeUuid"
            options={withCurrent(toOptions(types), bed?.type?.name ?? '', bed?.type?.uuid)}
            rules={{ required }}
          />
        ) : (
          <WholeRow>
            <InlineNotice kind="info" title={t('bedTypeNeeded', 'Every bed needs a type, and there are none yet')} />
            <Button kind="tertiary" onClick={addType} size={buttonSize}>
              {t('addBedType', 'Add bed type')}
            </Button>
          </WholeRow>
        )}
        {bed && !bed.hasPatient ? (
          <SelectField
            control={control}
            emptyText={null}
            helperText={
              bed.status === occupiedStatus
                ? t('occupiedWithoutPatient', 'It is marked as occupied, but there is no patient in it.')
                : undefined
            }
            label={t('status', 'Status')}
            name="status"
            options={withCurrent(
              // Only the assignment of a patient occupies a bed.
              statuses.filter(({ value }) => value !== occupiedStatus || value === bed.status),
              bed.status,
              bed.status,
            )}
          />
        ) : null}
        {tags.length || bed?.tags.length ? (
          <CheckboxListField
            control={control}
            label={t('bedTags', 'Bed tags')}
            name="tagUuids"
            // A bed may still have a tag that was removed, and this is where it can lose it.
            options={toOptions([
              ...tags,
              ...(bed?.tags ?? []).filter((tag) => !tags.some(({ uuid }) => uuid === tag.uuid)),
            ])}
          />
        ) : null}
        {bed ? null : (
          <CheckboxField control={control} label={t('keepAddingBeds', 'Keep adding beds')} name="keepsAdding" />
        )}
      </FieldGrid>
      {bed ? (
        <RemovalSection
          explanation={t('removeBedExplanation', 'It will no longer appear in Hospitalization.')}
          obstacle={
            bed.status === occupiedStatus ? t('bedCannotBeRemoved', 'An occupied bed cannot be removed.') : undefined
          }
          onRemove={removeThisBed}
          refusalReason={t('removeBedRefused', 'Check that there is no patient in it, and try again.')}
          title={t('removeBedNamed', 'Remove bed {{number}}?', {
            interpolation: { escapeValue: false },
            number: bed.number,
          })}
        >
          {t('removeBed', 'Remove bed')}
        </RemovalSection>
      ) : null}
    </FormLayout>
  );
};

/** Adds a bed to a ward, or changes it. */
const BedForm: React.FC<Workspace2DefinitionProps<BedFormProps>> = ({
  closeWorkspace,
  launchChildWorkspace,
  workspaceProps,
}) => {
  const { t } = useTranslation();
  const { bedUuid, wardUuid } = workspaceProps ?? {};
  const { data: wards, error: wardsFailure, readAgain } = useWards();
  const { data: types, error: typesFailure } = useBedTypes();
  const { data: tags, error: tagsFailure } = useBedTags();
  const bed = findBed(wards ?? [], bedUuid);

  return (
    <FormPanel
      closeWorkspace={closeWorkspace}
      error={wardsFailure ?? typesFailure ?? tagsFailure}
      isGone={Boolean(bedUuid && wards && !bed)}
      isLoading={!wards || !types || !tags}
      title={bedUuid ? t('editBed', 'Edit bed') : t('addBed', 'Add bed')}
    >
      {(onDirtyChange) => (
        <BedEditor
          bed={bed}
          closeWorkspace={closeWorkspace}
          launchChildWorkspace={launchChildWorkspace}
          onDirtyChange={onDirtyChange}
          readWardsAgain={readAgain}
          tags={tags}
          types={types}
          wardUuid={wardUuid}
          wards={wards}
        />
      )}
    </FormPanel>
  );
};

export default BedForm;
