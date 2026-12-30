import { useAppContext, useFeatureFlag } from '@openmrs/esm-framework';
import { InlineNotice } from '@openmrs/esm-patient-common-lib';
import { type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useBedStatusText } from '../beds/bed-status';
import { type Bed, type BedLayout, type WardViewContext } from '../types';
import { getPatientDisplayName } from '../utils';
import { OptionField } from './option-field.component';

/** The value of the field when the patient stays without a bed. */
export const noBed = 'none';

export function useWardBeds() {
  const isBedManagementModuleInstalled = useFeatureFlag('bedmanagement-module');
  const { wardPatientGroupDetails } = useAppContext<WardViewContext>('ward-view-context') ?? {};
  const beds: Array<BedLayout> = isBedManagementModuleInstalled ? (wardPatientGroupDetails?.bedLayouts ?? []) : [];

  return {
    // The ward shares what it knows a moment after a panel opens: until then nothing has failed.
    areBedsKnown: !isBedManagementModuleInstalled || !wardPatientGroupDetails || wardPatientGroupDetails.areBedsKnown,
    beds,
    bedsFailure: isBedManagementModuleInstalled ? wardPatientGroupDetails?.bedsFailure : undefined,
    /** Whether the hospital registers its beds. */
    hasBeds: isBedManagementModuleInstalled,
    findBed: (value: string) => beds.find(({ bedId }) => String(bedId) === value),
  };
}

interface BedFieldProps<T extends FieldValues> {
  control: Control<T>;
  /** Where the patient is now, if it is in this ward. */
  currentBed?: Pick<Bed, 'id'> | null;
  name: FieldPath<T>;
  /** Why a bed cannot be chosen, if there is a reason. */
  validate?: (bed: string) => string | undefined;
}

/** The beds of the ward, with who is in each one. */
export function BedField<T extends FieldValues>({ control, currentBed, name, validate }: BedFieldProps<T>) {
  const { t } = useTranslation();
  const getStatusText = useBedStatusText();
  const { areBedsKnown, beds, bedsFailure, findBed } = useWardBeds();

  if (bedsFailure && !areBedsKnown) {
    return (
      <InlineNotice
        kind="error"
        subtitle={t('errorLoadingBedDetailsMessage', 'No se pudieron cargar los datos de camas. Intente nuevamente.')}
        title={t('errorLoadingBedDetails', 'Error loading bed details')}
      />
    );
  }

  if (!beds.length) {
    return null;
  }

  const describeBed = ({ bedId, patients, status }: BedLayout) => {
    if (bedId === currentBed?.id) {
      return [t('currentBed', 'Current bed')];
    }

    return patients?.length
      ? patients.filter(Boolean).map((patient) => getPatientDisplayName({ patient }))
      : [t('emptyText', 'Empty'), getStatusText(status)];
  };
  const options = [
    ...beds.map((bed) => ({
      label: [bed.bedNumber, ...describeBed(bed)].filter(Boolean).join(' · '),
      value: String(bed.bedId),
    })),
    { label: t('noBed', 'No bed'), value: noBed },
  ];

  return (
    <OptionField
      control={control}
      label={t('bed', 'Bed')}
      name={name}
      options={options}
      rules={{
        // The chosen bed may have been taken off the ward in the meantime.
        validate: (bed: string) =>
          bed === noBed || findBed(bed)
            ? (validate?.(bed) ?? true)
            : t('bedRequired', 'Choose a bed, or say that there is none yet'),
      }}
    />
  );
}
