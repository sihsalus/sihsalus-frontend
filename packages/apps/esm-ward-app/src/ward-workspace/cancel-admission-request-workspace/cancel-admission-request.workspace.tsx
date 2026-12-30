import { type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import React from 'react';
import type { WardPatientWorkspaceProps } from '../../types';
import CancelAdmissionRequest from './cancel-admission-request.component';

/** Cancels a request for this ward, from the list of its requests. */
const CancelAdmissionRequestWorkspace: React.FC<Workspace2DefinitionProps<WardPatientWorkspaceProps, {}, {}>> = ({
  closeWorkspace,
  workspaceProps,
}) => <CancelAdmissionRequest {...workspaceProps} closeWorkspace={closeWorkspace} />;

export default CancelAdmissionRequestWorkspace;
