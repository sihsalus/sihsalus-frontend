import { getCoreTranslation, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import {
  FieldGrid,
  FormLayout,
  FormPanel,
  RemovalSection,
  SaveButtons,
  SelectField,
  TextField,
  withCurrent,
} from '@openmrs/esm-patient-common-lib';
import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  type CashPoint,
  descriptionLength,
  nameLength,
  removeCashPoint,
  saveCashPoint,
  useCashPoints,
  usePlaces,
} from '../billable-service.resource';
import { useRecordForm } from '../use-record-form';

export interface CashPointFormProps {
  /** The cash point to change. Without it, the form adds a new one. */
  cashPointUuid?: string;
}

interface CashPointEditorProps extends Pick<Workspace2DefinitionProps, 'closeWorkspace'> {
  cashPoint?: CashPoint;
  cashPoints: Array<CashPoint>;
  onDirtyChange: (isDirty: boolean) => void;
  places: ReturnType<typeof usePlaces>['data'];
  refresh: () => void;
}

const CashPointEditor: React.FC<CashPointEditorProps> = ({
  cashPoint,
  cashPoints,
  closeWorkspace,
  onDirtyChange,
  places,
  refresh,
}) => {
  const { t } = useTranslation();
  const { checkName, finish, notice, send } = useRecordForm({
    closeWorkspace,
    records: cashPoints,
    refresh,
    uuid: cashPoint?.uuid,
  });
  const {
    control,
    formState: { isDirty, isSubmitting },
    handleSubmit,
  } = useForm({
    defaultValues: {
      description: cashPoint?.description ?? '',
      location: cashPoint?.location?.uuid ?? '',
      name: cashPoint?.name ?? '',
    },
  });

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);

  const save = ({ description, location, ...values }: { description: string; location: string; name: string }) => {
    const name = values.name.trim();
    return send(saveCashPoint({ description: description.trim(), location, name }, cashPoint?.uuid), name, {
      accepted: t('cashPointSaved', 'Cash point saved'),
      refused: t('cashPointNotSaved', 'The cash point could not be saved'),
    });
  };

  const removeThisCashPoint = async (reason: string) => {
    await removeCashPoint(cashPoint.uuid, reason);
    finish(t('cashPointRemoved', 'Cash point removed'), cashPoint.name);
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
          label={t('name', 'Name')}
          maxLength={nameLength}
          name="name"
          rules={{ validate: checkName }}
        />
        <SelectField
          control={control}
          label={t('location', 'Location')}
          name="location"
          options={withCurrent(
            places.map(({ display, uuid }) => ({ label: display, value: uuid })),
            cashPoint?.location?.display,
            cashPoint?.location?.uuid,
          )}
          rules={{ required: getCoreTranslation('required') }}
        />
        <TextField
          control={control}
          label={t('descriptionOptional', 'Description (optional)')}
          maxLength={descriptionLength}
          name="description"
        />
      </FieldGrid>
      {cashPoint ? (
        <RemovalSection
          asksReason
          explanation={t(
            'removeCashPointExplanation',
            'It can no longer be chosen for a bill. The bills that it already has are kept.',
          )}
          modal="billing-removal-modal"
          obstacle={
            cashPoints.length === 1
              ? t(
                  'onlyCashPoint',
                  'It cannot be removed because it is the only one, and every bill needs a cash point.',
                )
              : undefined
          }
          onRemove={removeThisCashPoint}
          title={t('removeNamed', 'Remove {{name}}?', {
            interpolation: { escapeValue: false },
            name: cashPoint.name,
          })}
        >
          {t('removeCashPoint', 'Remove cash point')}
        </RemovalSection>
      ) : null}
    </FormLayout>
  );
};

/** Adds a cash point, or changes it. */
const CashPointForm: React.FC<Workspace2DefinitionProps<CashPointFormProps>> = ({ closeWorkspace, workspaceProps }) => {
  const { t } = useTranslation();
  const { cashPointUuid } = workspaceProps ?? {};
  const { data: cashPoints, error: cashPointsFailure, refresh } = useCashPoints();
  const { data: places, error: placesFailure } = usePlaces();
  const cashPoint = cashPoints?.find(({ uuid }) => uuid === cashPointUuid);

  return (
    <FormPanel
      closeWorkspace={closeWorkspace}
      error={cashPointsFailure ?? placesFailure}
      isGone={Boolean(cashPointUuid && cashPoints && !cashPoint)}
      isLoading={!cashPoints || !places}
      title={cashPointUuid ? t('editCashPoint', 'Edit cash point') : t('addCashPoint', 'Add cash point')}
    >
      {(onDirtyChange) => (
        <CashPointEditor
          cashPoint={cashPoint}
          cashPoints={cashPoints}
          closeWorkspace={closeWorkspace}
          onDirtyChange={onDirtyChange}
          places={places}
          refresh={refresh}
        />
      )}
    </FormPanel>
  );
};

export default CashPointForm;
