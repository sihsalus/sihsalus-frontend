import React from 'react';
import type { WardPatientWorkspaceDefinition } from '../../types';
import CancelAdmissionRequest from './cancel-admission-request.component';

/** Cancels the pending transfer of a patient of this ward, from their card. */
const WardPatientCancelAdmissionRequestWorkspace: React.FC<WardPatientWorkspaceDefinition> = ({
  closeWorkspace,
  groupProps: { wardPatient },
}) => <CancelAdmissionRequest closeWorkspace={closeWorkspace} wardPatient={wardPatient} />;

export default WardPatientCancelAdmissionRequestWorkspace;
