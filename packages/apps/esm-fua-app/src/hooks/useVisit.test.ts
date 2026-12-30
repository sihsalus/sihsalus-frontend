import { makeUrl, openmrsFetch } from '@openmrs/esm-framework';
import {
  FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID,
  INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID,
  SIS_ACCREDITATION_CHECKED_AT_VISIT_ATTRIBUTE_TYPE_UUID,
  SIS_ACCREDITATION_STATUS_VISIT_ATTRIBUTE_TYPE_UUID,
} from '@openmrs/esm-patient-common-lib';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { SWRConfig } from 'swr';

import { resolveFuaGeneratorEndpoint } from '../constant';

import { revalidateFuaRequestCaches } from './useFuaRequests';
import {
  FuaGenerationError,
  generateFuaFromVisit,
  generateFuasFromVisits,
  getVisitAccreditationCheckedAt,
  getVisitAccreditationStatusUuid,
  getVisitFinanciadorDisplay,
  getVisitFinanciadorUuid,
  getVisitInsuranceNumber,
  isSisFinanciador,
  useVisits,
  type VisitSummary,
} from './useVisit';

vi.mock('@openmrs/esm-framework', async () => ({
  ...(await vi.importActual('@openmrs/esm-framework')),
  makeUrl: vi.fn((path: string) => `/openmrs${path}`),
  openmrsFetch: vi.fn(),
}));

vi.mock('./useFuaRequests', () => ({
  revalidateFuaRequestCaches: vi.fn(),
}));

const mockFetch = vi.fn<typeof window.fetch>();
const mockMakeUrl = vi.mocked(makeUrl);
const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockRevalidateFuaRequestCaches = vi.mocked(revalidateFuaRequestCaches);

describe('FUA generation requests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetch.mockReset();
    vi.stubGlobal('fetch', mockFetch);
    mockRevalidateFuaRequestCaches.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('handles a 401 locally instead of delegating to the redirecting OpenMRS fetcher', async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'Contract mismatch' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(generateFuaFromVisit('visit/unsafe?value')).rejects.toEqual(
      expect.objectContaining({
        name: 'FuaGenerationError',
        status: 401,
        responseBody: { error: { message: 'Contract mismatch' } },
      }),
    );

    expect(mockMakeUrl).toHaveBeenCalledWith('/ws/module/fua/generateFromVisit/visit%2Funsafe%3Fvalue');
    expect(mockFetch).toHaveBeenCalledWith(
      '/openmrs/ws/module/fua/generateFromVisit/visit%2Funsafe%3Fvalue',
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        redirect: 'manual',
      }),
    );
    expect(mockOpenmrsFetch).not.toHaveBeenCalled();
    expect(mockRevalidateFuaRequestCaches).not.toHaveBeenCalled();
  });

  it('returns the response and revalidates FUA caches after a successful generation', async () => {
    const response = new Response(JSON.stringify({ uuid: 'fua-uuid' }), { status: 200 });
    mockFetch.mockResolvedValueOnce(response);

    await expect(generateFuaFromVisit('visit-uuid')).resolves.toBe(response);

    expect(mockRevalidateFuaRequestCaches).toHaveBeenCalledTimes(1);
  });

  it('converts network failures into a recoverable FUA generation error', async () => {
    const networkError = new TypeError('Network request failed');
    mockFetch.mockRejectedValueOnce(networkError);

    await expect(generateFuaFromVisit('visit-uuid')).rejects.toEqual(
      expect.objectContaining({
        name: 'FuaGenerationError',
        status: null,
        responseBody: networkError,
      }),
    );
    expect(mockRevalidateFuaRequestCaches).not.toHaveBeenCalled();
  });

  it('reports partial bulk failures without redirecting or rejecting the whole operation', async () => {
    mockFetch
      .mockResolvedValueOnce(new Response(JSON.stringify({ uuid: 'fua-1' }), { status: 200 }))
      .mockResolvedValueOnce(new Response('Invalid visit payload', { status: 422 }));

    await expect(generateFuasFromVisits(['visit-1', 'visit-2'])).resolves.toEqual({ successful: 1, failed: 1 });

    expect(mockOpenmrsFetch).not.toHaveBeenCalled();
    expect(mockRevalidateFuaRequestCaches).toHaveBeenCalledTimes(1);
  });

  it('preserves the HTTP status and non-JSON response body for diagnostics', async () => {
    mockFetch.mockResolvedValueOnce(new Response('Service unavailable', { status: 503 }));

    const error = await generateFuaFromVisit('visit-uuid').catch((caughtError) => caughtError);

    expect(error).toBeInstanceOf(FuaGenerationError);
    expect(error).toMatchObject({ status: 503, responseBody: 'Service unavailable' });
  });
});

describe('visit financiador helpers', () => {
  const sisConceptUuid = 'sis-concept-uuid';
  const legacySisUuids = ['legacy-gratuito-uuid', 'legacy-semicontributivo-uuid'];

  const visit: VisitSummary = {
    uuid: 'visit-uuid',
    attributes: [
      {
        uuid: 'attr-financiador',
        attributeType: { uuid: FINANCIADOR_VISIT_ATTRIBUTE_TYPE_UUID },
        value: { uuid: sisConceptUuid, display: 'SIS' },
      },
      {
        uuid: 'attr-acreditacion',
        attributeType: { uuid: SIS_ACCREDITATION_STATUS_VISIT_ATTRIBUTE_TYPE_UUID },
        value: { uuid: 'vigente-concept-uuid', display: 'Vigente' },
      },
      {
        uuid: 'attr-numero-afiliacion',
        attributeType: { uuid: INSURANCE_NUMBER_VISIT_ATTRIBUTE_TYPE_UUID },
        value: 'SIS-AFILIACION-001',
      },
      {
        uuid: 'attr-acreditacion-fecha',
        attributeType: { uuid: SIS_ACCREDITATION_CHECKED_AT_VISIT_ATTRIBUTE_TYPE_UUID },
        value: '2026-08-11T14:30:00.000-05:00',
      },
    ],
  };

  it('reads the financiador and accreditation status from the visit attributes', () => {
    expect(getVisitFinanciadorUuid(visit)).toBe(sisConceptUuid);
    expect(getVisitFinanciadorDisplay(visit)).toBe('SIS');
    expect(getVisitInsuranceNumber(visit)).toBe('SIS-AFILIACION-001');
    expect(getVisitAccreditationStatusUuid(visit)).toBe('vigente-concept-uuid');
    expect(getVisitAccreditationCheckedAt(visit)).toBe('2026-08-11T14:30:00.000-05:00');
  });

  it('returns null when the visit has no financiador or accreditation attributes', () => {
    const bareVisit: VisitSummary = { uuid: 'visit-uuid', attributes: [] };

    expect(getVisitFinanciadorUuid(bareVisit)).toBeNull();
    expect(getVisitFinanciadorDisplay(bareVisit)).toBeNull();
    expect(getVisitInsuranceNumber(bareVisit)).toBeNull();
    expect(getVisitAccreditationStatusUuid(bareVisit)).toBeNull();
    expect(getVisitAccreditationCheckedAt(bareVisit)).toBeNull();
    expect(getVisitFinanciadorUuid({ uuid: 'visit-uuid' })).toBeNull();
  });

  it('treats the canonical SIS concept and legacy SIS products as SIS', () => {
    expect(isSisFinanciador(sisConceptUuid, sisConceptUuid, legacySisUuids)).toBe(true);
    expect(isSisFinanciador('legacy-gratuito-uuid', sisConceptUuid, legacySisUuids)).toBe(true);
    expect(isSisFinanciador('private-concept-uuid', sisConceptUuid, legacySisUuids)).toBe(false);
    expect(isSisFinanciador(null, sisConceptUuid, legacySisUuids)).toBe(false);
  });
});

describe('useVisits', () => {
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(SWRConfig, { value: { provider: () => new Map(), shouldRetryOnError: false } }, children);

  const respondWith = (uuids: Array<string>, hasNext = false) =>
    mockOpenmrsFetch.mockResolvedValueOnce({
      ok: true,
      data: { results: uuids.map((uuid) => ({ uuid })), links: hasNext ? [{ rel: 'next', uri: 'unused' }] : [] },
    } as unknown as Awaited<ReturnType<typeof openmrsFetch>>);

  const getRequestedStartIndexes = () =>
    mockOpenmrsFetch.mock.calls.map(([url]) => /&startIndex=(\d+)$/.exec(String(url))?.[1] ?? null);

  beforeEach(() => {
    mockOpenmrsFetch.mockReset();
  });

  it('makes a single request when the server returns every visit in one page', async () => {
    respondWith(['visit-1']);

    const { result } = renderHook(() => useVisits(), { wrapper });

    await waitFor(() => expect(result.current.hasLoadedVisits).toBe(true));
    expect(result.current.visits.map(({ uuid }) => uuid)).toEqual(['visit-1']);
    expect(getRequestedStartIndexes()).toEqual([null]);
  });

  it('keeps older visits that fall outside the first page', async () => {
    respondWith(['visit-5', 'visit-4'], true);
    respondWith(['visit-3', 'visit-2'], true);
    respondWith(['visit-1']);

    const { result } = renderHook(() => useVisits(), { wrapper });

    await waitFor(() => expect(result.current.hasLoadedVisits).toBe(true));
    expect(result.current.visits.map(({ uuid }) => uuid)).toEqual([
      'visit-5',
      'visit-4',
      'visit-3',
      'visit-2',
      'visit-1',
    ]);
    expect(getRequestedStartIndexes()).toEqual([null, '2', '4']);
  });

  it('does not repeat a visit pushed to the next page by a new arrival', async () => {
    respondWith(['visit-3', 'visit-2'], true);
    respondWith(['visit-2', 'visit-1']);

    const { result } = renderHook(() => useVisits(), { wrapper });

    await waitFor(() => expect(result.current.hasLoadedVisits).toBe(true));
    expect(result.current.visits.map(({ uuid }) => uuid)).toEqual(['visit-3', 'visit-2', 'visit-1']);
  });

  it('reports an error instead of an incomplete list when a page fails', async () => {
    respondWith(['visit-2'], true);
    mockOpenmrsFetch.mockRejectedValueOnce(new Error('Server unavailable'));

    const { result } = renderHook(() => useVisits(), { wrapper });

    await waitFor(() => expect(result.current.isError).toBeInstanceOf(Error));
    expect(result.current.hasLoadedVisits).toBe(false);
    expect(result.current.visits).toEqual([]);
  });

  it('stops with an error when the server announces more visits but returns none', async () => {
    respondWith([], true);

    const { result } = renderHook(() => useVisits(), { wrapper });

    await waitFor(() => expect(result.current.isError).toBeInstanceOf(Error));
    expect(mockOpenmrsFetch).toHaveBeenCalledTimes(1);
  });
});

describe('resolveFuaGeneratorEndpoint', () => {
  it('falls back to the relative gateway path when no endpoint is configured', () => {
    expect(resolveFuaGeneratorEndpoint('')).toBe('/services/fua-generator');
    expect(resolveFuaGeneratorEndpoint('   ')).toBe('/services/fua-generator');
    expect(resolveFuaGeneratorEndpoint(undefined)).toBe('/services/fua-generator');
  });

  it('keeps an explicitly configured absolute endpoint', () => {
    expect(resolveFuaGeneratorEndpoint('https://example.org/fua')).toBe('https://example.org/fua');
  });
});
