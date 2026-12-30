import { formatDate, formatDatetime, type Session } from '@openmrs/esm-framework';
import type { DicomStudy, OrthancConfiguration, RequestProcedure } from '../../types';
import { dicomTextLength } from './dicom-text';

/** DICOM DA for ScheduledProcedureStepStartDate; time is sent separately as TM. */
export function toDicomDate(date: Date): string {
  if (
    !(date instanceof Date) ||
    !Number.isFinite(date.getTime()) ||
    date.getFullYear() < 1 ||
    date.getFullYear() > 9999
  )
    throw new Error('Invalid scheduled date');
  return `${date.getFullYear().toString().padStart(4, '0')}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
}

/**
 * The imaging module reports an active request as either `progress` (legacy) or `in progress`
 * (after a step is added or a worklist callback). Both map to the single `progress` status
 * used by the request table and its filter.
 */
export function normalizeRequestStatus(status: string | null | undefined): string {
  const normalized = (status ?? '').trim().toLowerCase();
  return normalized === 'in progress' ? 'progress' : normalized;
}

/** Accession Number is DICOM SH (at most 16 characters). */
export function generateAccessionNumber(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

/** DICOM TM for a 24-hour `HH:mm` value, as produced by a native time input. */
export function toDicomTime(time: string): string {
  const parts = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!parts) throw new Error('Invalid scheduled time');
  return `${parts[1]}${parts[2]}00`;
}

/** Reads a DICOM DA (`yyyyMMdd`) or ISO date, and optionally its time, as local time. */
export function parseDicomDate(date?: string | null, time?: string | null): Date | null {
  const dateParts = /^(\d{4})[-.]?(\d{2})[-.]?(\d{2})(?!\d)/.exec((date ?? '').trim());
  if (!dateParts) return null;
  const [year, month, day] = dateParts.slice(1).map(Number);
  const [hours, minutes] = parseDicomTime(time) ?? [0, 0];
  const parsed = new Date(year, month - 1, day, hours, minutes);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day ? parsed : null;
}

function parseDicomTime(time?: string | null): Array<number> | null {
  const timeParts = /^(\d{2}):?(\d{2})/.exec((time ?? '').trim());
  return timeParts ? timeParts.slice(1).map(Number) : null;
}

/** Equipment may send dates that cannot be read; those are shown as received. */
export function formatDicomDate(date?: string | null): string {
  const parsed = parseDicomDate(date);
  return parsed ? formatDate(parsed, { time: false }) : (date ?? '').trim();
}

export function formatDicomDatetime(date?: string | null, time?: string | null): string {
  const parsed = parseDicomDate(date, time);
  if (!parsed) return [date, time].filter(Boolean).join(' ');
  return parseDicomTime(time) ? formatDatetime(parsed) : formatDicomDate(date);
}

/** Newest first; studies without a readable date go last. */
export function compareStudyDates(a: Pick<DicomStudy, 'studyDate'>, b: Pick<DicomStudy, 'studyDate'>): number {
  return (parseDicomDate(b.studyDate)?.getTime() ?? 0) - (parseDicomDate(a.studyDate)?.getTime() ?? 0);
}

/** DICOM PN separates name parts with `^` and alternative spellings with `=`. */
export function formatDicomPersonName(name?: string | null): string {
  return (name ?? '')
    .split('=')[0]
    .split('^')
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ');
}

/** Suggested for people fields; a name that does not fit is left for the user to shorten. */
export function getSignedInName(session?: Session | null): string {
  const name = (session?.user?.person?.display ?? '').trim();
  return name.length <= dicomTextLength ? name : '';
}

/**
 * Imaging module 1.2.9 and earlier return the requesting physician in `requestDescription`.
 * That name must never be shown, or saved again, as the requested exam.
 */
export function getRequestedExam({
  requestDescription,
  requestingPhysician,
}: Pick<RequestProcedure, 'requestDescription' | 'requestingPhysician'>): string {
  const exam = (requestDescription ?? '').trim();
  return exam === (requestingPhysician ?? '').trim() ? '' : exam;
}

/** Orders DICOM IS values such as series and instance numbers; missing numbers go last. */
export function compareDicomNumbers(a?: string | null, b?: string | null): number {
  return toSortableNumber(a) - toSortableNumber(b);
}

function toSortableNumber(value?: string | null): number {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isNaN(parsed) ? Number.MAX_SAFE_INTEGER : parsed;
}

/**
 *
 * @param configurationUrl The configuration url for the orthanc server
 * @param specialUrl Part of the url for dicom view or ohif view
 * @param params
 */
export function buildURL(
  configurationUrl: string,
  specialUrl: string,
  params: Array<{ code: string; value: string }>,
): string {
  if (!configurationUrl) {
    return '';
  }

  const normalizedBaseUrl = `${trimTrailingSlash(configurationUrl)}/`;
  const normalizedSpecialUrl = specialUrl.replace(/^\/+/, '');
  const basicUrl = new URL(normalizedSpecialUrl, normalizedBaseUrl);
  for (const { code, value } of params) {
    basicUrl.searchParams.set(code, value);
  }
  return basicUrl.toString();
}

function getSafeHttpUrl(url: string | undefined | null): URL | null {
  if (!url) {
    return null;
  }

  try {
    const parsedUrl = new URL(url);
    if (
      (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') ||
      parsedUrl.username ||
      parsedUrl.password ||
      parsedUrl.search ||
      parsedUrl.hash
    ) {
      return null;
    }
    return parsedUrl;
  } catch {
    return null;
  }
}

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function getBrowserOrigin(): URL | null {
  const origin = globalThis.location?.origin;
  return getSafeHttpUrl(origin);
}

export function getOrthancPublicRoot(configuration: OrthancConfiguration): string {
  // The proxy is the explicit browser mapping; the backend URL may be private.
  const configuredRoot = getSafeHttpUrl(configuration?.orthancProxyUrl);
  return configuredRoot ? trimTrailingSlash(configuredRoot.toString()) : '';
}

export function getOhifPublicRoot(): string {
  const browserOrigin = getBrowserOrigin();
  return browserOrigin ? `${trimTrailingSlash(browserOrigin.toString())}/imaging` : '';
}

export function buildOrthancStudyUrl(configuration: OrthancConfiguration, studyInstanceUID: string): string {
  const orthancRoot = getOrthancPublicRoot(configuration);
  if (!orthancRoot) {
    return '';
  }

  const searchParams = new URLSearchParams({ StudyInstanceUID: studyInstanceUID, expand: 'series' });
  return `${orthancRoot}/ui/app/#/filtered-studies?${searchParams.toString()}`;
}

export function buildOhifViewerUrl(
  params: Array<{ code: string; value: string }>,
  configuration: OrthancConfiguration,
): string {
  const origin = getBrowserOrigin();
  const root = getOrthancPublicRoot(configuration);
  // SIHSALUS OHIF serves exactly this Orthanc. Never silently query another PACS.
  if (!origin || root !== `${trimTrailingSlash(origin.toString())}/orthanc`) return '';
  return buildURL(getOhifPublicRoot(), '/viewer', params);
}

export function openInNewWindow(url: string): void {
  if (!url) {
    return;
  }

  globalThis.open(url, '_blank', 'noopener,noreferrer');
}

/** Name of a tab with the number of items that it lists. */
export function withCount(label: string, items?: Array<unknown>): string {
  return items?.length ? `${label} (${items.length})` : label;
}
