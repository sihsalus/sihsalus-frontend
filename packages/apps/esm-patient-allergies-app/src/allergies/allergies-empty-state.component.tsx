import { Button } from '@carbon/react';
import { showSnackbar, useLayoutType, userHasAccess, useSession } from '@openmrs/esm-framework';
import { EmptyState, launchPatientWorkspace } from '@openmrs/esm-patient-common-lib';
import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { allergiesEditPrivilege, patientAllergiesFormWorkspace } from '../constants';
import type { AllergyStatus } from '../types';
import { confirmNoKnownAllergies } from './allergy-intolerance.resource';

interface AllergiesEmptyStateProps {
  patientUuid: string;
  status?: AllergyStatus;
  reload: () => void;
}

/** Tells apart that nobody has asked about allergies from having none, and lets staff record either answer. */
const AllergiesEmptyState: React.FC<AllergiesEmptyStateProps> = ({ patientUuid, status, reload }) => {
  const { t } = useTranslation();
  const session = useSession();
  const canEdit = userHasAccess(allergiesEditPrivilege, session?.user);
  const isTablet = useLayoutType() === 'tablet';
  const [isSaving, setIsSaving] = useState(false);

  const launchAllergiesForm = useCallback(() => launchPatientWorkspace(patientAllergiesFormWorkspace), []);

  const handleConfirm = useCallback(async () => {
    setIsSaving(true);
    try {
      await confirmNoKnownAllergies(patientUuid);
      showSnackbar({
        isLowContrast: true,
        kind: 'success',
        title: t('noKnownAllergiesSaved', 'Saved: no known allergies'),
      });
    } catch (error) {
      console.error('Error confirming that the patient has no known allergies: ', error);
      showSnackbar({
        isLowContrast: false,
        kind: 'error',
        title: t('noKnownAllergiesNotSaved', 'It was not saved. Try again'),
      });
    } finally {
      setIsSaving(false);
      reload();
    }
  }, [patientUuid, reload, t]);

  return (
    <EmptyState
      displayText={t('allergyIntolerances', 'allergy intolerances')}
      headerTitle={t('allergies', 'Allergies')}
      launchForm={canEdit ? launchAllergiesForm : undefined}
      message={
        status === 'noneKnown'
          ? t('noKnownAllergies', 'No known allergies')
          : t('allergiesNotAssessed', 'Not assessed. Ask the patient')
      }
    >
      {canEdit && status !== 'noneKnown' ? (
        <Button disabled={isSaving} kind="ghost" onClick={handleConfirm} size={isTablet ? 'lg' : 'sm'}>
          {t('confirmNoKnownAllergies', 'Confirm no known allergies')}
        </Button>
      ) : null}
    </EmptyState>
  );
};

export default AllergiesEmptyState;
