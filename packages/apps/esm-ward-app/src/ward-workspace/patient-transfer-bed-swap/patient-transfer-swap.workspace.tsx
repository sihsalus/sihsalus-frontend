import { ContentSwitcher, Switch } from '@carbon/react';
import { isDesktop, useLayoutType } from '@openmrs/esm-framework';
import { FormLoader } from '@openmrs/esm-patient-common-lib';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useKnownVisit } from '../../hooks/useKnownVisit';
import type { WardPatientWorkspaceDefinition } from '../../types';
import { useWardBeds } from '../bed-field.component';
import { WardPanel } from '../ward-panel/ward-panel.component';
import PatientAdmitOrTransferForm from './patient-admit-or-transfer-request-form.component';
import PatientBedSwapForm from './patient-bed-swap-form.component';
import styles from './patient-transfer-swap.scss';

type Section = 'bed' | 'ward';

/** Moves a patient of the ward: to another ward, which has to receive them, or to another bed of this one. */
export default function PatientTransferAndSwapWorkspace({
  closeWorkspace,
  groupProps,
}: WardPatientWorkspaceDefinition) {
  const { t } = useTranslation();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const { error, isLoading, wardPatient } = useKnownVisit(groupProps.wardPatient);
  const { hasBeds } = useWardBeds();
  // Whoever has no bed yet needs one before anything else.
  const [section, setSection] = useState<Section>(hasBeds && !wardPatient.bed ? 'bed' : 'ward');
  const [isRequestDirty, setIsRequestDirty] = useState(false);
  const [isBedDirty, setIsBedDirty] = useState(false);
  const formProps = { closeWorkspace, relatedPatients: groupProps.relatedTransferPatients, wardPatient };

  return (
    <WardPanel
      hasUnsavedChanges={isRequestDirty || isBedDirty}
      title={t('transferOrBed', 'Transfer or change of bed')}
      wardPatient={wardPatient}
    >
      <FormLoader error={error} isLoading={isLoading}>
        {hasBeds ? (
          <div className={styles.sections}>
            <ContentSwitcher
              onChange={({ name }) => setSection(name as Section)}
              selectedIndex={section === 'ward' ? 0 : 1}
              size={size}
            >
              <Switch name="ward" text={t('anotherWard', 'Another ward')} />
              <Switch name="bed" text={t('bedInThisWard', 'Bed in this ward')} />
            </ContentSwitcher>
          </div>
        ) : null}
        {/* What was typed in one of them is still there when coming back from the other. */}
        <div className={styles.section} hidden={section !== 'ward'}>
          <PatientAdmitOrTransferForm {...formProps} onDirtyChange={setIsRequestDirty} />
        </div>
        {hasBeds ? (
          <div className={styles.section} hidden={section !== 'bed'}>
            <PatientBedSwapForm {...formProps} onDirtyChange={setIsBedDirty} />
          </div>
        ) : null}
      </FormLoader>
    </WardPanel>
  );
}
