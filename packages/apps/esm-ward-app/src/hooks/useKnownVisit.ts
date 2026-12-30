import { useVisit } from '@openmrs/esm-framework';
import type { WardPatient } from '../types';

/**
 * A patient of the ward with their visit, which comes with their admission or with their request. Somebody can have a
 * bed without either of them, or they could not be read: then their visit is asked for, instead of taking for granted
 * that they have none.
 */
export function useKnownVisit(wardPatient: WardPatient) {
  const { activeVisit, error, isLoading } = useVisit(wardPatient.visit ? null : wardPatient.patient.uuid);

  return wardPatient.visit
    ? { error: null, isLoading: false, wardPatient }
    : { error, isLoading, wardPatient: { ...wardPatient, visit: activeVisit } };
}
