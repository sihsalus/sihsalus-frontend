import { ChartLineData, Eyedropper, Growth, Stethoscope, UserFollow } from '@carbon/react/icons';
import { type Session, userHasAccess } from '@openmrs/esm-framework';
import { growthDevelopmentPrivilege, immunizationPrivilege } from '../constants';

export const integratedCredSections = [
  {
    id: 'antecedents',
    labelKey: 'credAntecedentsTab',
    icon: UserFollow,
    readPrivileges: [growthDevelopmentPrivilege],
  },
  {
    id: 'control',
    labelKey: 'credControlTab',
    icon: Stethoscope,
    readPrivileges: [growthDevelopmentPrivilege],
  },
  {
    id: 'growth',
    labelKey: 'credGrowthTab',
    icon: ChartLineData,
    readPrivileges: [growthDevelopmentPrivilege],
  },
  {
    id: 'development',
    labelKey: 'credDevelopmentTab',
    icon: Growth,
    readPrivileges: [growthDevelopmentPrivilege],
  },
  {
    id: 'immunization',
    labelKey: 'credImmunizationTab',
    icon: Eyedropper,
    readPrivileges: [immunizationPrivilege],
  },
] as const;

export type IntegratedCredSectionId = (typeof integratedCredSections)[number]['id'];

export function canReadIntegratedCred(session: Session | null | undefined): boolean {
  const user = session?.user;
  return Boolean(session?.authenticated && user?.uuid && userHasAccess(growthDevelopmentPrivilege, user));
}
