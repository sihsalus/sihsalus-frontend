import { Button } from '@carbon/react';
import { RowButton } from '@openmrs/esm-patient-common-lib';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React from 'react';
import { rosterEditPrivilege } from './constants';

interface EditAccessProps {
  children: string;
  onClick: () => void;
}

/** Whoever consults the roster may not be allowed to change it. */
export const AddButton: React.FC<EditAccessProps> = ({ children, onClick }) => (
  <RequirePrivilege hideUnauthorized privilege={rosterEditPrivilege}>
    <Button onClick={onClick} size="md">
      {children}
    </Button>
  </RequirePrivilege>
);

/** The name of a row, which only opens its form for whoever can change it. */
export const EditableName: React.FC<EditAccessProps> = ({ children, onClick }) => (
  <RequirePrivilege fallback={children} privilege={rosterEditPrivilege}>
    <RowButton onClick={onClick}>{children}</RowButton>
  </RequirePrivilege>
);
