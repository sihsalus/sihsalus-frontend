import { type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type WardPatientWorkspaceProps } from '../../types';
import PatientAdmitOrTransferForm from '../patient-transfer-bed-swap/patient-admit-or-transfer-request-form.component';
import { WardPanel } from '../ward-panel/ward-panel.component';

/** Sends to another ward a request that this one cannot attend. */
const PatientTransferRequestWorkspace: React.FC<Workspace2DefinitionProps<WardPatientWorkspaceProps, {}, {}>> = ({
  closeWorkspace,
  workspaceProps: { relatedTransferPatients, wardPatient },
}) => {
  const { t } = useTranslation();
  const [isDirty, setIsDirty] = useState(false);

  return (
    <WardPanel
      hasUnsavedChanges={isDirty}
      relatedPatients={relatedTransferPatients}
      title={t('requestAnotherWard', 'Request another ward')}
      wardPatient={wardPatient}
    >
      <PatientAdmitOrTransferForm
        closeWorkspace={closeWorkspace}
        isForEverybody
        onDirtyChange={setIsDirty}
        relatedPatients={relatedTransferPatients}
        wardPatient={wardPatient}
      />
    </WardPanel>
  );
};

export default PatientTransferRequestWorkspace;
