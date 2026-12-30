import { Button } from '@carbon/react';
import { isDesktop, useLayoutType, useWorkspace2Context } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useCanEditWards } from '../../hooks/useCanEditWards';
import type { WardPatient } from '../../types';
import styles from './admission-request-card.scss';

interface AdmissionRequestCardActionsProps {
  wardPatient: WardPatient;
  relatedTransferPatients?: WardPatient[];
}

const AdmissionRequestCardActions: React.FC<AdmissionRequestCardActionsProps> = ({
  wardPatient,
  relatedTransferPatients,
}) => {
  const { t } = useTranslation();
  const canEdit = useCanEditWards();
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';
  const { launchChildWorkspace } = useWorkspace2Context();

  if (!canEdit) {
    return null;
  }

  const open = (workspaceName: string) =>
    void launchChildWorkspace(workspaceName, { relatedTransferPatients, wardPatient });

  return (
    <div className={styles.actions}>
      <Button kind="ghost" onClick={() => open('cancel-admission-request-workspace')} size={size}>
        {t('cancelRequest', 'Cancel request')}
      </Button>
      <Button kind="ghost" onClick={() => open('transfer-elsewhere-workspace')} size={size}>
        {t('requestAnotherWard', 'Request another ward')}
      </Button>
      <Button onClick={() => open('admit-patient-form-workspace')} size={size}>
        {wardPatient.inpatientRequest.dispositionType === 'TRANSFER'
          ? t('receivePatient', 'Receive patient')
          : t('admitPatient', 'Admit patient')}
      </Button>
    </div>
  );
};

export default AdmissionRequestCardActions;
