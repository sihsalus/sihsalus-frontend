import { type Location, type Patient, showNotification, useConfig } from '@openmrs/esm-framework';
import type { TFunction } from 'i18next';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { isFreeBed } from '../beds/bed-status';
import {
  type ColoredObsTagsElementConfig,
  type IdentifierElementConfig,
  type ObsElementConfig,
  type PatientAddressElementConfig,
  type PendingItemsElementConfig,
  type WardConfigObject,
  type WardDefinition,
} from '../config-schema';
import type {
  AdmissionLocationFetchResponse,
  Bed,
  BedLayout,
  InpatientAdmission,
  InpatientRequest,
  WardMetricType,
  WardPatient,
  WardPatientGroupDetails,
} from '../types';
import { filterFemale, filterNewborns, filterReproductiveAge } from '../utils';

// the server side has 2 slightly incompatible types for Bed
export function bedLayoutToBed(bedLayout: BedLayout): Bed {
  return {
    id: bedLayout.bedId,
    uuid: bedLayout.bedUuid,
    bedNumber: bedLayout.bedNumber,
    bedType: bedLayout.bedType,
    row: bedLayout.rowNumber,
    column: bedLayout.columnNumber,
    status: bedLayout.status,
  };
}

export function filterBeds(admissionLocation: AdmissionLocationFetchResponse): BedLayout[] {
  // admissionLocation.bedLayouts can contain row+column positions with no bed,
  // filter out layout positions with no real bed
  const collator = new Intl.Collator([], { numeric: true });
  const bedLayouts = (admissionLocation?.bedLayouts ?? [])
    .filter((bl) => bl.bedId)
    .sort((bedA, bedB) => collator.compare(bedA.bedNumber, bedB.bedNumber));

  return bedLayouts;
}

/** Somebody admitted, with the bed that they have on the ward if there is one. */
export const getAdmittedPatient = (inpatientAdmission: InpatientAdmission, bed: Bed | null = null): WardPatient => ({
  bed,
  inpatientAdmission,
  inpatientRequest: inpatientAdmission.currentInpatientRequest ?? null,
  patient: inpatientAdmission.patient,
  visit: inpatientAdmission.visit,
});

/** Somebody expected on the ward, with the admission that they have on another one if there is one. */
export const getRequestedPatient = (
  inpatientRequest: InpatientRequest,
  inpatientAdmission: InpatientAdmission | null = null,
): WardPatient => ({
  bed: null,
  inpatientAdmission,
  inpatientRequest,
  patient: inpatientRequest.patient,
  visit: inpatientRequest.visit,
});

export function getPatientsInBed(
  bedLayout: BedLayout,
  { inpatientAdmissionsByPatientUuid, wardAdmittedPatientsWithBed }: WardPatientGroupDetails,
): Array<WardPatient> {
  const bed = bedLayoutToBed(bedLayout);

  return (bedLayout.patients ?? []).filter(Boolean).map((patient) => {
    const admissionHere = wardAdmittedPatientsWithBed.get(patient.uuid);
    if (admissionHere) {
      return getAdmittedPatient(admissionHere, bed);
    }

    // They have a bed of the ward without being admitted to it: all that is known comes from the bed.
    const admissionElsewhere = inpatientAdmissionsByPatientUuid.get(patient.uuid) ?? null;
    return {
      bed,
      inpatientAdmission: admissionElsewhere,
      inpatientRequest: null,
      patient,
      visit: admissionElsewhere?.visit,
    };
  });
}

export function getWardMetrics({
  bedLayouts,
  wardAdmittedPatientsWithBed,
  wardPatientPendingCount,
  wardUnadmittedPatientsWithBed,
  wardUnassignedPatientsList,
}: WardPatientGroupDetails): Record<WardMetricType, number> {
  // Those admitted who have a bed, those who do not have it yet, and those in a bed without being admitted
  const patients = [
    ...Array.from(wardAdmittedPatientsWithBed.values(), ({ patient }) => patient),
    ...wardUnassignedPatientsList.map(({ patient }) => patient),
    ...Array.from(wardUnadmittedPatientsWithBed.values()),
  ];

  return {
    femalesOfReproductiveAge: filterReproductiveAge(filterFemale(patients)).length,
    freeBeds: bedLayouts.filter(isFreeBed).length,
    newborns: filterNewborns(patients).length,
    patients: patients.length,
    pendingOut: wardPatientPendingCount,
    totalBeds: bedLayouts.length,
  };
}

export function createAndGetWardPatientGrouping(
  inpatientAdmissionsAtCurrentLocation: InpatientAdmission[],
  admissionLocation: AdmissionLocationFetchResponse,
  inpatientRequests: InpatientRequest[],
  inpatientAdmissionsAtOtherLocations: InpatientAdmission[],
  currentWardLocation: Location,
) {
  const admissionsHere = inpatientAdmissionsAtCurrentLocation ?? [];
  const inpatientAdmissionsByPatientUuid = new Map<string, InpatientAdmission>(
    [...admissionsHere, ...(inpatientAdmissionsAtOtherLocations ?? [])].map((admission) => [
      admission.patient.uuid,
      admission,
    ]),
  );

  const wardAdmittedPatientsWithBed = new Map<string, InpatientAdmission>();
  const wardUnadmittedPatientsWithBed = new Map<string, Patient>();
  const bedLayouts = admissionLocation ? filterBeds(admissionLocation) : [];
  const allWardPatientUuids = new Set<string>();
  const wardPatientPendingCount = admissionsHere.filter(({ currentInpatientRequest }) =>
    ['TRANSFER', 'DISCHARGE'].includes(currentInpatientRequest?.dispositionType),
  ).length;
  bedLayouts.forEach((bedLayout) => {
    const patients = bedLayout.patients ?? [];
    patients.filter(Boolean).forEach((patient) => {
      const admission = inpatientAdmissionsByPatientUuid.get(patient.uuid);
      allWardPatientUuids.add(patient.uuid);
      if (admission && admission.currentInpatientLocation?.uuid === currentWardLocation?.uuid) {
        wardAdmittedPatientsWithBed.set(patient.uuid, admission);
      } else {
        wardUnadmittedPatientsWithBed.set(patient.uuid, patient);
      }
    });
  });

  const wardUnassignedPatientsList = admissionsHere.filter(({ patient }) => !allWardPatientUuids.has(patient.uuid));

  for (const { patient } of [...admissionsHere, ...(inpatientRequests ?? [])]) {
    allWardPatientUuids.add(patient.uuid);
  }

  return {
    wardAdmittedPatientsWithBed,
    wardUnadmittedPatientsWithBed,
    wardPatientPendingCount,
    bedLayouts,
    wardUnassignedPatientsList,
    allWardPatientUuids,
    inpatientAdmissionsByPatientUuid,
  };
}

export function getWardMetricNameTranslation(name: WardMetricType, t: TFunction) {
  const names: Record<WardMetricType, string> = {
    femalesOfReproductiveAge: t('mothers', 'Mothers'),
    freeBeds: t('freeBeds', 'Free beds'),
    newborns: t('infants', 'Infants'),
    patients: t('patients', 'Patients'),
    pendingOut: t('pendingOut', 'Pending out'),
    totalBeds: t('totalBeds', 'Total beds'),
  };

  return names[name];
}

export function useElementConfig(elementType: 'obs', id: string): ObsElementConfig;
export function useElementConfig(elementType: 'patientIdentifier', id: string): IdentifierElementConfig;
export function useElementConfig(elementType: 'patientAddress', id: string): PatientAddressElementConfig;
export function useElementConfig(elementType: 'coloredObsTags', id: string): ColoredObsTagsElementConfig;
export function useElementConfig(elementType: 'pendingItems', id: string): PendingItemsElementConfig;
export function useElementConfig(elementType, id: string): object {
  const config = useConfig<WardConfigObject>();
  const { t } = useTranslation();

  try {
    return config?.patientCardElements?.[elementType]?.find((elementConfig) => elementConfig?.id === id);
  } catch (_e) {
    showNotification({
      title: t('errorConfiguringPatientCard', 'Error configuring patient card'),
      kind: 'error',
      critical: true,
      description: t(
        'errorConfiguringPatientCardMessage',
        'Unable to find configuration for {{elementType}}, id: {{id}}',
        {
          elementType,
          id,
        },
      ),
    });
    return null;
  }
}

export function useWardConfig(locationUuid: string): WardDefinition {
  const { wards } = useConfig<WardConfigObject>();

  const currentWardConfig = useMemo(() => {
    const cardDefinition = wards?.find((wardDef) => {
      return (
        wardDef.appliedTo == null ||
        wardDef.appliedTo?.length === 0 ||
        wardDef.appliedTo.some((criteria) => criteria.location === locationUuid)
      );
    });

    return cardDefinition;
  }, [wards, locationUuid]);

  if (!currentWardConfig) {
    console.warn(
      'No ward card configuration has `appliedTo` criteria that matches the current location. Using the default configuration.',
    );
    return { id: 'default-ward' };
  }

  return currentWardConfig;
}
