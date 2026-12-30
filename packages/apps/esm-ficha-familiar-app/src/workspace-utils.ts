import { type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { launchPatientWorkspace } from '@openmrs/esm-patient-common-lib';

export interface FichaFamiliarWorkspaceProps {
  patientUuid?: string;
  /** The relationship that is changed. */
  relationShipUuid?: string;
}

export type FichaFamiliarWorkspaceComponentProps = Workspace2DefinitionProps<
  FichaFamiliarWorkspaceProps,
  Record<string, unknown>,
  { patientUuid?: string }
>;

type FichaFamiliarWorkspace =
  | 'contact-list-form'
  | 'family-relationship-form'
  | 'other-relationship-form'
  | 'relationship-update-form';

export function launchFichaFamiliarWorkspace(name: FichaFamiliarWorkspace, props: FichaFamiliarWorkspaceProps) {
  launchPatientWorkspace(name, props);
}

/** The patient of the chart where the form was opened. */
export const getPatientUuid = ({
  groupProps,
  workspaceProps,
}: Pick<FichaFamiliarWorkspaceComponentProps, 'groupProps' | 'workspaceProps'>) =>
  workspaceProps?.patientUuid ?? groupProps?.patientUuid ?? '';
