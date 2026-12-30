import { useConnectivity, userHasAccess, useSession } from '@openmrs/esm-framework';
import { imagingEditPrivilege } from '../constants';

interface ImagingAccess {
  canWrite: boolean;
  isOnline: boolean;
  userUuid?: string;
}

/** UI availability follows the registered privilege; API authorization remains authoritative. */
export function useImagingAccess(editPrivilege = imagingEditPrivilege): ImagingAccess {
  const session = useSession();
  const isOnline = useConnectivity();
  const canWrite = !!session?.authenticated && !!isOnline && userHasAccess(editPrivilege, session?.user);
  return { canWrite, isOnline: !!isOnline, userUuid: session?.user?.uuid };
}
