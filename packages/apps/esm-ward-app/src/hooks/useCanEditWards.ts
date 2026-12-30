import { userHasAccess, useSession } from '@openmrs/esm-framework';
import { wardEditPrivilege } from '../constant';

/** Whether whoever is signed in can change something on the wards, and not only look at them. */
export function useCanEditWards() {
  const session = useSession();
  return userHasAccess(wardEditPrivilege, session?.user);
}
