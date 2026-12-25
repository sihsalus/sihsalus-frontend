import { type BaseOpenmrsData } from '../BaseOpenmrsData';
import { type UserRoleScopeLocation } from './UserRoleScopeLocation';
import { type UserRoleScopeOperationType } from './UserRoleScopeOperationType';

export interface UserRoleScope extends BaseOpenmrsData {
  userUuid?: string;
  role?: string;
  userName?: string;
  userGivenName?: string;
  userFamilyName?: string;
  permanent: boolean;
  /** A day without an hour, or nothing when it is permanent. */
  activeFrom?: string | null;
  activeTo?: string | null;
  enabled: boolean;
  locations: UserRoleScopeLocation[];
  operationTypes: UserRoleScopeOperationType[];
}
