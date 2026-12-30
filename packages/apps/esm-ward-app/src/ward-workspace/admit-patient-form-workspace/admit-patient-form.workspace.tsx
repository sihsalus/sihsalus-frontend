import { type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import React from 'react';
import type { WardPatientWorkspaceProps } from '../../types';
import { AdmissionPanel } from '../admission-panel/admission-panel.component';

/** Attends the request of a patient who is waiting for a place on the ward. */
const AdmitPatientFormWorkspace: React.FC<Workspace2DefinitionProps<WardPatientWorkspaceProps>> = ({
  closeWorkspace,
  workspaceProps: { relatedTransferPatients, wardPatient },
}) => (
  <AdmissionPanel closeWorkspace={closeWorkspace} relatedPatients={relatedTransferPatients} wardPatient={wardPatient} />
);

export default AdmitPatientFormWorkspace;
