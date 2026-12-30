import { openmrsFetch } from '@openmrs/esm-framework';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type PropsWithChildren } from 'react';
import { SWRConfig } from 'swr';
import { describe, expect, it, vi } from 'vitest';
import { useActiveCalendar } from './vaccination-calendar.resource';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const pentavalent = '41844230-91cc-5983-8c28-1275dda75b6f';
const ofTheNorm = [{ vaccineConceptUuid: pentavalent, sequences: [{ sequenceLabel: '1ra Dosis', sequenceNumber: 1 }] }];

const wrapper = ({ children }: PropsWithChildren) =>
  createElement(SWRConfig, { value: { dedupingInterval: 0, provider: () => new Map() } }, children);

async function calendarWith(saved: unknown) {
  mockOpenmrsFetch.mockResolvedValue({
    data: {
      results: saved ? [{ property: 'vaccinationschedule.schedule.PE', value: JSON.stringify(saved) }] : [],
    },
  } as Awaited<ReturnType<typeof openmrsFetch>>);
  const { result } = renderHook(() => useActiveCalendar({ sequenceDefinitions: ofTheNorm }), { wrapper });
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  return result.current;
}

const version = (conceptUuid: string, number = 1, status = 'published') => ({
  version: number,
  status,
  updatedAt: '2026-06-01T00:00:00.000Z',
  entries: [{ conceptUuid, name: 'Pentavalente', schedule: { '2m': 'required', '4m': 'required', '6m': 'optional' } }],
});

describe('useActiveCalendar', () => {
  it('uses the calendar of the norm when the facility published none', async () => {
    expect(await calendarWith(null)).toMatchObject({ publishedVersion: null, sequenceDefinitions: ofTheNorm });
  });

  it('keeps the doses of the norm when what was saved names no real vaccine', async () => {
    const calendar = await calendarWith({ activeVersion: 1, versions: [version('pentavalente')] });

    expect(calendar).toMatchObject({ publishedVersion: null, sequenceDefinitions: ofTheNorm });
  });

  it('uses the active version that the facility published', async () => {
    const calendar = await calendarWith({
      activeVersion: 2,
      versions: [version(pentavalent, 1, 'retired'), version(pentavalent, 2)],
    });

    expect(calendar.publishedVersion?.version).toBe(2);
    expect(calendar.sequenceDefinitions).toEqual([
      {
        vaccineConceptUuid: pentavalent,
        sequences: [
          {
            sequenceLabel: '2m',
            sequenceNumber: 1,
            intervalInDaysAfterPreviousDose: undefined,
            minAgeInDays: 60,
            minsaLabel: '2 meses',
          },
          {
            sequenceLabel: '4m',
            sequenceNumber: 2,
            intervalInDaysAfterPreviousDose: 60,
            minAgeInDays: 120,
            minsaLabel: '4 meses',
          },
          {
            sequenceLabel: '6m opcional',
            sequenceNumber: 3,
            intervalInDaysAfterPreviousDose: 60,
            minAgeInDays: 180,
            minsaLabel: '6 meses',
          },
        ],
      },
    ]);
  });

  it('understands the previous format, with a single version', async () => {
    const { status, ...previous } = version(pentavalent, 3);

    expect(status).toBe('published');
    expect((await calendarWith(previous)).publishedVersion).toMatchObject({ status: 'published', version: 3 });
  });
});
