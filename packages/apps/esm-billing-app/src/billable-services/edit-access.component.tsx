import { Button } from '@carbon/react';
import { RowButton } from '@openmrs/esm-patient-common-lib';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React from 'react';
import { billingEditPrivilege } from '../constants';

interface EditAccessProps {
  children: string;
  onClick: () => void;
}

/** Whoever sees what is charged may not be allowed to add anything to it. */
export const AddButton: React.FC<EditAccessProps> = ({ children, onClick }) => (
  <RequirePrivilege hideUnauthorized privilege={billingEditPrivilege}>
    <Button onClick={onClick} size="md">
      {children}
    </Button>
  </RequirePrivilege>
);

/** The name of a row, which only opens its form for whoever can change it. */
export const EditableName: React.FC<EditAccessProps> = ({ children, onClick }) => (
  <RequirePrivilege fallback={children} privilege={billingEditPrivilege}>
    <RowButton onClick={onClick}>{children}</RowButton>
  </RequirePrivilege>
);
