/** @module @category UI */

import { openmrsFetch, restBaseUrl, userHasAccess } from '@openmrs/esm-api';
import { useConfig, useSession } from '@openmrs/esm-react-utils';
import useSWR from 'swr';
import { type StyleguideConfigObject } from '../config-schema';

export interface UsePatientPhotoResult {
  data: { dateTime: string; imageSrc: string } | null;
  error?: Error;
  isLoading: boolean;
}

interface ObsFetchResponse {
  results: Array<PhotoObs>;
}

interface PhotoObs {
  comment?: string;
  display: string;
  obsDatetime: string;
  uuid: string;
  value: {
    display: string;
    links: {
      rel: string;
      uri: string;
    };
  };
}

// SIHSALUS historically stored profile photos with the generic image concept
// used by the Attachments module. Keep a narrowly filtered fallback so those
// photos remain visible without allowing ordinary clinical images to become
// the patient's avatar.
const legacyAttachmentImageConceptUuid = '7cac8397-53cd-4f00-a6fe-028e8d743f8e';
const legacyPatientPhotoComment = 'patient photo';
const legacyPatientPhotoFilename = /(^|[/|]\s*)patient-photo\.(png|jpe?g)$/;

function getObsDatetime(obs: PhotoObs) {
  const timestamp = new Date(obs.obsDatetime).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

function getLatestPhoto(observations: Array<PhotoObs>, predicate: (obs: PhotoObs) => boolean = () => true) {
  return observations.filter(predicate).reduce<PhotoObs | undefined>((latest, candidate) => {
    if (!latest) {
      return candidate;
    }

    return getObsDatetime(candidate) > getObsDatetime(latest) ? candidate : latest;
  }, undefined);
}

function isLegacyPatientPhoto(obs: PhotoObs) {
  const comment = obs.comment?.trim().toLowerCase();
  const displays = [obs.display, obs.value?.display]
    .filter((display): display is string => Boolean(display))
    .map((display) => display.trim().toLowerCase());
  const hasPatientPhotoFilename = displays.some((display) => legacyPatientPhotoFilename.test(display));

  return comment === legacyPatientPhotoComment || hasPatientPhotoFilename;
}

/**
 * The server writes its own address in the link, which behind the gateway is not
 * the one of the page: the browser would block the image as coming from elsewhere.
 */
function toPagePath(uri: string) {
  if (!uri) {
    return uri;
  }
  const { pathname, search } = new URL(uri, window.location.origin);
  return `${pathname}${search}`;
}

export function usePatientPhoto(patientUuid: string): UsePatientPhotoResult {
  const { patientPhotoConceptUuid } = useConfig<StyleguideConfigObject>({
    externalModuleName: '@openmrs/esm-styleguide',
  });

  const { user } = useSession();
  const canReadPhotos = Boolean(user && userHasAccess('Get Observations', user));
  const url =
    canReadPhotos && patientUuid && patientPhotoConceptUuid
      ? `${restBaseUrl}/obs?patient=${patientUuid}&concept=${patientPhotoConceptUuid}&v=full`
      : null;

  const primary = useSWR<{ data: ObsFetchResponse }, Error>(url, openmrsFetch);
  const primaryItem = getLatestPhoto(
    primary.data?.data?.results ?? [],
    patientPhotoConceptUuid === legacyAttachmentImageConceptUuid ? isLegacyPatientPhoto : undefined,
  );
  const shouldLoadLegacyPhoto = Boolean(
    url &&
      patientPhotoConceptUuid !== legacyAttachmentImageConceptUuid &&
      !primary.isLoading &&
      !primary.error &&
      !primaryItem,
  );
  const legacyUrl = shouldLoadLegacyPhoto
    ? `${restBaseUrl}/obs?patient=${patientUuid}&concept=${legacyAttachmentImageConceptUuid}&v=full`
    : null;
  const legacy = useSWR<{ data: ObsFetchResponse }, Error>(legacyUrl, openmrsFetch);
  if (!canReadPhotos) {
    return { data: null, isLoading: false };
  }

  const legacyItem = getLatestPhoto(legacy.data?.data?.results ?? [], isLegacyPatientPhoto);
  const item = primaryItem ?? legacyItem;

  const isLoading = primary.isLoading || (Boolean(legacyUrl) && legacy.isLoading);

  return {
    data: item
      ? {
          dateTime: item?.obsDatetime,
          imageSrc: toPagePath(item?.value?.links?.uri),
        }
      : null,
    error: legacy.error ?? primary.error,
    isLoading,
  };
}
