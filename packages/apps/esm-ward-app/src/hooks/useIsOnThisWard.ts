import { type InpatientAdmission } from '../types';
import useWardLocation from './useWardLocation';

/** Whether an admission is, now, on the ward of the page. */
export function useIsOnThisWard(inpatientAdmission?: InpatientAdmission | null) {
  const { location } = useWardLocation();

  return Boolean(location) && inpatientAdmission?.currentInpatientLocation?.uuid === location.uuid;
}
