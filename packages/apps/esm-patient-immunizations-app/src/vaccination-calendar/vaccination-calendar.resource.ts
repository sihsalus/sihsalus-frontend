import { type FetchResponse, openmrsFetch } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import useSWR from 'swr';
import type { ImmunizationSequenceDefinition, ImmunizationWidgetConfigObject } from '../types/fhir-immunization-domain';

const SETTING_PROPERTY = 'vaccinationschedule.schedule.PE';

const AGE_PERIODS = [
  { id: 'rn', label: 'RN', ageRange: '0 días', minAgeInDays: 0 },
  { id: '2m', label: '2m', ageRange: '2 meses', minAgeInDays: 60 },
  { id: '4m', label: '4m', ageRange: '4 meses', minAgeInDays: 120 },
  { id: '6m', label: '6m', ageRange: '6 meses', minAgeInDays: 180 },
  { id: '12m', label: '12m', ageRange: '12 meses', minAgeInDays: 365 },
  { id: '15m', label: '15m', ageRange: '15 meses', minAgeInDays: 456 },
  { id: '18m', label: '18m', ageRange: '18 meses', minAgeInDays: 548 },
  { id: '2a', label: '2a', ageRange: '2 años', minAgeInDays: 730 },
  { id: '4a', label: '4a', ageRange: '4 años', minAgeInDays: 1460 },
  { id: '5a', label: '5a', ageRange: '5 años', minAgeInDays: 1825 },
] as const;

type AgePeriodId = (typeof AGE_PERIODS)[number]['id'];
type DoseStatus = 'required' | 'optional' | 'empty';

interface ScheduleEntry {
  conceptUuid: string;
  name: string;
  schedule: Partial<Record<AgePeriodId, DoseStatus>>;
}

interface ScheduleVersion {
  version: number;
  status: 'published' | 'retired';
  updatedAt: string;
  updatedBy?: string;
  entries: ScheduleEntry[];
}

interface VersionedScheduleData {
  activeVersion: number | null;
  versions: ScheduleVersion[];
}

type ScheduleData = ScheduleVersion;

interface SystemSetting {
  property: string;
  value: string;
}

interface SystemSettingResults {
  results: SystemSetting[];
}

function isLegacyScheduleData(value: unknown): value is Omit<ScheduleVersion, 'status'> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as ScheduleVersion).version === 'number' &&
    Array.isArray((value as ScheduleVersion).entries)
  );
}

function isVersionedScheduleData(value: unknown): value is VersionedScheduleData {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as VersionedScheduleData).versions) &&
    ('activeVersion' in value || (value as VersionedScheduleData).versions.length > 0)
  );
}

function normalizeScheduleData(value: unknown): VersionedScheduleData | null {
  if (isVersionedScheduleData(value)) {
    return {
      activeVersion:
        value.activeVersion ?? value.versions.find((version) => version.status === 'published')?.version ?? null,
      versions: value.versions.map((version) => ({
        ...version,
        status: version.status ?? 'retired',
      })),
    };
  }

  if (isLegacyScheduleData(value)) {
    return {
      activeVersion: value.version,
      versions: [
        {
          ...value,
          status: 'published',
        },
      ],
    };
  }

  return null;
}

function parseScheduleData(value: string): VersionedScheduleData | null {
  try {
    return normalizeScheduleData(JSON.parse(value));
  } catch {
    return null;
  }
}

function getActiveScheduleVersion(scheduleStore: VersionedScheduleData | null | undefined) {
  if (!scheduleStore?.versions.length) {
    return null;
  }

  return (
    scheduleStore.versions.find((version) => version.version === scheduleStore.activeVersion) ??
    scheduleStore.versions.find((version) => version.status === 'published') ??
    scheduleStore.versions.at(-1) ??
    null
  );
}

function useVaccinationSchedule() {
  const url = `/ws/rest/v1/systemsetting?q=${SETTING_PROPERTY}&v=default`;
  const { data, isLoading } = useSWR<FetchResponse<SystemSettingResults>, Error>(url, openmrsFetch);

  const value = data?.data?.results?.find((s) => s.property === SETTING_PROPERTY)?.value;
  const scheduleData = useMemo(() => (value ? getActiveScheduleVersion(parseScheduleData(value)) : null), [value]);

  return { isLoading, scheduleData };
}

// The old editor saved names such as "hvb" instead of concepts: with them no dose of the norm would reach the chart.
const isConceptUuid = (value: string) => /^[0-9a-z-]{36}$/i.test(value);

function scheduleEntriesToSequenceDefinitions(
  scheduleData: ScheduleData | null | undefined,
): Array<ImmunizationSequenceDefinition> {
  return (
    scheduleData?.entries
      .filter((entry) => isConceptUuid(entry.conceptUuid))
      .map((entry) => {
        const scheduledPeriods = AGE_PERIODS.filter((period) => entry.schedule[period.id] !== undefined);

        return {
          vaccineConceptUuid: entry.conceptUuid,
          sequences: scheduledPeriods.map((period, index) => {
            const previousPeriod = scheduledPeriods[index - 1];
            const status = entry.schedule[period.id];

            return {
              sequenceLabel: status === 'optional' ? `${period.label} opcional` : period.label,
              sequenceNumber: index + 1,
              intervalInDaysAfterPreviousDose: previousPeriod
                ? period.minAgeInDays - previousPeriod.minAgeInDays
                : undefined,
              minAgeInDays: period.minAgeInDays,
              minsaLabel: period.ageRange,
            };
          }),
        };
      })
      .filter((definition) => definition.sequences.length > 0) ?? []
  );
}

/** The calendar in force: the one the facility published, when it names real vaccines, or else the one of the norm. */
export function useActiveCalendar(config: Pick<ImmunizationWidgetConfigObject, 'sequenceDefinitions'>) {
  const { isLoading, scheduleData } = useVaccinationSchedule();
  const published = useMemo(() => scheduleEntriesToSequenceDefinitions(scheduleData), [scheduleData]);

  return {
    isLoading,
    publishedVersion: published.length > 0 ? scheduleData : null,
    sequenceDefinitions: published.length > 0 ? published : config.sequenceDefinitions,
  };
}
