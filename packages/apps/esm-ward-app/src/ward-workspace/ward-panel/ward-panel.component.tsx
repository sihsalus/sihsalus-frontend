import { getCoreTranslation, Workspace2 } from '@openmrs/esm-framework';
import { CheckboxListField, FormButton, FormLayout, InlineNotice } from '@openmrs/esm-patient-common-lib';
import React, { type ReactNode } from 'react';
import { type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { type useWardAction } from '../../hooks/useWardAction';
import { type WardPatient } from '../../types';
import { getPatientDisplayName } from '../../utils';
import WardPatientWorkspaceBanner from '../patient-banner/patient-banner.component';
import styles from './ward-panel.scss';

interface WardPanelProps {
  children: ReactNode;
  hasUnsavedChanges?: boolean;
  /** Those who go with the patient, when the panel is also about them. */
  relatedPatients?: Array<WardPatient>;
  title: string;
  wardPatient: WardPatient;
}

/** A panel about a patient of the ward, who is always in sight above what can be done for them. */
export const WardPanel: React.FC<WardPanelProps> = ({
  children,
  hasUnsavedChanges = false,
  relatedPatients = [],
  title,
  wardPatient,
}) => (
  <Workspace2 hasUnsavedChanges={hasUnsavedChanges} title={title}>
    <div className={styles.panel}>
      {[wardPatient, ...relatedPatients].map((person) => (
        <WardPatientWorkspaceBanner key={person.patient.uuid} wardPatient={person} />
      ))}
      {children}
    </div>
  </Workspace2>
);

interface NoActiveVisitProps {
  /** What can be done about it. */
  children?: ReactNode;
  subtitle?: string;
}

/** What is recorded for a patient goes in their visit: without one there is nothing to fill in. */
export const NoActiveVisit: React.FC<NoActiveVisitProps> = ({ children, subtitle }) => {
  const { t } = useTranslation();

  return (
    <div className={styles.obstacle}>
      <InlineNotice subtitle={subtitle} title={t('patienthasNoActiveVisit', 'Patient has no active visit')} />
      {children}
    </div>
  );
};

interface WardFormProps {
  action: Pick<ReturnType<typeof useWardAction>, 'isReady' | 'isSaving' | 'notice'>;
  children: ReactNode;
  /** Whether something of this patient, or of this form, prevents saving it. */
  isBlocked?: boolean;
  onCancel: () => void;
  onSubmit: () => void;
  saveName: string;
}

export const WardForm: React.FC<WardFormProps> = ({
  action: { isReady, isSaving, notice },
  children,
  isBlocked = false,
  onCancel,
  onSubmit,
  saveName,
}) => (
  <FormLayout
    buttons={
      <>
        <FormButton disabled={isSaving} kind="secondary" onClick={onCancel}>
          {getCoreTranslation('cancel')}
        </FormButton>
        <FormButton disabled={isBlocked || isSaving || !isReady} isWorking={isSaving} type="submit">
          {saveName}
        </FormButton>
      </>
    }
    notice={notice}
    onSubmit={onSubmit}
  >
    {children}
  </FormLayout>
);

interface RelatedPatientsFieldProps<T extends FieldValues> {
  control: Control<T>;
  label: string;
  name: FieldPath<T>;
  relatedPatients: Array<WardPatient>;
}

/** Who of those who share the bed goes with the patient. */
export function RelatedPatientsField<T extends FieldValues>({
  control,
  label,
  name,
  relatedPatients,
}: RelatedPatientsFieldProps<T>) {
  return relatedPatients.length ? (
    <CheckboxListField
      control={control}
      label={label}
      name={name}
      options={relatedPatients.map((person) => ({ label: getPatientDisplayName(person), value: person.patient.uuid }))}
    />
  ) : null;
}
