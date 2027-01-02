import { openmrsFetch, useAppContext } from '@openmrs/esm-framework';
import { renderHook } from '@testing-library/react';
import useSWR from 'swr';

import type { Mock, MockedFunction } from 'vitest';
import { cancelFuaRequest, setFuaEstado, useFuaEstados, useFuaRequests, useFuasByPatient } from './useFuaRequests';

vi.mock('swr');
vi.mock('@openmrs/esm-framework', async () => ({
  ...(await vi.importActual('@openmrs/esm-framework')),
  openmrsFetch: vi.fn(),
  useAppContext: vi.fn(),
}));

const mockUseSWR = useSWR as MockedFunction<typeof useSWR>;
const mockUseAppContext = useAppContext as MockedFunction<typeof useAppContext>;
const mockOpenmrsFetch = openmrsFetch as MockedFunction<typeof openmrsFetch>;

// Use local-date constructor to avoid UTC-midnight timezone shifts
const mockDateRange: [Date, Date] = [new Date(2024, 0, 1), new Date(2024, 0, 31)];

const mockFuaOrders = [
  {
    uuid: 'fua-1',
    id: 1,
    visitUuid: 'visit-1',
    name: 'FUA Test',
    payload: '{}',
    fuaEstado: { uuid: 'estado-1', id: 1, nombre: 'Pendiente' },
    fechaCreacion: new Date(2024, 0, 15).getTime(),
    fechaActualizacion: new Date(2024, 0, 15).getTime(),
  },
  {
    uuid: 'fua-2',
    id: 2,
    visitUuid: 'visit-2',
    name: 'FUA Test 2',
    payload: '{}',
    fuaEstado: null,
    fechaCreacion: new Date(2024, 0, 16).getTime(),
    fechaActualizacion: new Date(2024, 0, 16).getTime(),
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  mockUseAppContext.mockReturnValue({ dateRange: mockDateRange, dateFilterMode: 'none' });
});

describe('useFuaRequests', () => {
  it('calls /list when no status provided', () => {
    mockUseSWR.mockReturnValue({
      data: { data: mockFuaOrders },
      error: null,
      isLoading: false,
      mutate: vi.fn(),
      isValidating: false,
    } as ReturnType<typeof useSWR>);

    const { result } = renderHook(() => useFuaRequests());

    expect(mockUseSWR).toHaveBeenCalledWith('/ws/module/fua/list', expect.any(Function));
    expect(result.current.fuaOrders).toHaveLength(2);
  });

  it('counts all sent requests, including those beyond the first server page, without counting issued records', () => {
    const sent = Array.from({ length: 13 }, (_, i) => ({
      ...mockFuaOrders[0],
      id: 50 + i,
      fuaEstado: { id: 20, uuid: 'sent', nombre: ' ENVIADO A SETI-SIS ' },
    }));
    mockUseSWR.mockReturnValue({
      data: {
        data: [
          ...sent,
          ...mockFuaOrders,
          { ...sent[0], id: 90, activo: false },
          { ...sent[0], id: 91, fuaEstado: { id: 5, uuid: 'issued', nombre: 'EMITIDO' } },
        ],
      },
      error: null,
      isLoading: false,
      mutate: vi.fn(),
      isValidating: false,
    } as ReturnType<typeof useSWR>);

    const { result } = renderHook(() => useFuaRequests({ status: 'ENVIADO' }));
    expect(mockUseSWR).toHaveBeenCalledWith('/ws/module/fua/list', expect.any(Function));
    expect(result.current.fuaOrders).toEqual(sent);
  });

  it('builds /solicitudes URL with status', () => {
    mockUseSWR.mockReturnValue({
      data: { data: mockFuaOrders },
      error: null,
      isLoading: false,
      mutate: vi.fn(),
      isValidating: false,
    } as ReturnType<typeof useSWR>);

    renderHook(() => useFuaRequests({ status: 'IN_PROGRESS' }));

    const calledUrl = (mockUseSWR as Mock).mock.calls[0][0] as string;
    expect(calledUrl).toContain('/ws/module/fua/solicitudes');
    expect(calledUrl).toContain('status=En%20Proceso');
    expect(calledUrl).not.toContain('fechaInicio=');
    expect(calledUrl).not.toContain('fechaFin=');
  });

  it('maps COMPLETED status to Completado', () => {
    mockUseSWR.mockReturnValue({
      data: { data: [] },
      error: null,
      isLoading: false,
      mutate: vi.fn(),
      isValidating: false,
    } as ReturnType<typeof useSWR>);

    renderHook(() => useFuaRequests({ status: 'COMPLETED' }));

    const calledUrl = (mockUseSWR as Mock).mock.calls[0][0] as string;
    expect(calledUrl).toContain('status=Completado');
  });

  it('maps DECLINED status to Rechazado', () => {
    mockUseSWR.mockReturnValue({
      data: { data: [] },
      error: null,
      isLoading: false,
      mutate: vi.fn(),
      isValidating: false,
    } as ReturnType<typeof useSWR>);

    renderHook(() => useFuaRequests({ status: 'DECLINED' }));

    const calledUrl = (mockUseSWR as Mock).mock.calls[0][0] as string;
    expect(calledUrl).toContain('status=Rechazado');
  });

  it('filters newOrdersOnly (fuaEstado is null)', () => {
    mockUseSWR.mockReturnValue({
      data: { data: mockFuaOrders },
      error: null,
      isLoading: false,
      mutate: vi.fn(),
      isValidating: false,
    } as ReturnType<typeof useSWR>);

    const { result } = renderHook(() => useFuaRequests({ newOrdersOnly: true }));

    expect(result.current.fuaOrders).toHaveLength(1);
    expect(result.current.fuaOrders[0].uuid).toBe('fua-2');
  });

  it('filters by creation date range locally', () => {
    mockUseAppContext.mockReturnValue({ dateRange: mockDateRange, dateFilterMode: 'created' });
    mockUseSWR.mockReturnValue({
      data: {
        data: [
          { ...mockFuaOrders[0], fechaCreacion: new Date(2024, 0, 15).getTime() },
          { ...mockFuaOrders[1], fechaCreacion: new Date(2024, 1, 15).getTime() },
        ],
      },
      error: null,
      isLoading: false,
      mutate: vi.fn(),
      isValidating: false,
    } as ReturnType<typeof useSWR>);

    const { result } = renderHook(() => useFuaRequests());

    expect(result.current.fuaOrders).toHaveLength(1);
    expect(result.current.fuaOrders[0].uuid).toBe('fua-1');
  });

  it('filters by update date range when selected', () => {
    mockUseAppContext.mockReturnValue({ dateRange: mockDateRange, dateFilterMode: 'updated' });
    mockUseSWR.mockReturnValue({
      data: {
        data: [
          {
            ...mockFuaOrders[0],
            fechaCreacion: new Date(2023, 11, 15).getTime(),
            fechaActualizacion: new Date(2024, 0, 15).getTime(),
          },
          {
            ...mockFuaOrders[1],
            fechaCreacion: new Date(2024, 0, 15).getTime(),
            fechaActualizacion: new Date(2024, 1, 15).getTime(),
          },
        ],
      },
      error: null,
      isLoading: false,
      mutate: vi.fn(),
      isValidating: false,
    } as ReturnType<typeof useSWR>);

    const { result } = renderHook(() => useFuaRequests());

    expect(result.current.fuaOrders).toHaveLength(1);
    expect(result.current.fuaOrders[0].uuid).toBe('fua-1');
  });

  it('returns isLoading true while fetching', () => {
    mockUseSWR.mockReturnValue({
      data: undefined,
      error: null,
      isLoading: true,
      mutate: vi.fn(),
      isValidating: false,
    } as ReturnType<typeof useSWR>);

    const { result } = renderHook(() => useFuaRequests());

    expect(result.current.isLoading).toBe(true);
    expect(result.current.fuaOrders).toEqual([]);
  });

  it('returns error when fetch fails', () => {
    const mockError = new Error('Network error');
    mockUseSWR.mockReturnValue({
      data: undefined,
      error: mockError,
      isLoading: false,
      mutate: vi.fn(),
      isValidating: false,
    } as ReturnType<typeof useSWR>);

    const { result } = renderHook(() => useFuaRequests());

    expect(result.current.isError).toBe(mockError);
  });
});

describe('useFuaEstados', () => {
  it('calls /estado/list/', () => {
    mockUseSWR.mockReturnValue({
      data: { data: [{ uuid: 'estado-1', id: 1, nombre: 'Pendiente' }] },
      error: null,
      isLoading: false,
      mutate: vi.fn(),
      isValidating: false,
    } as ReturnType<typeof useSWR>);

    const { result } = renderHook(() => useFuaEstados());

    expect(mockUseSWR).toHaveBeenCalledWith('/ws/module/fua/estado/list/', openmrsFetch);
    expect(result.current.estados).toHaveLength(1);
  });
});

describe('setFuaEstado', () => {
  it('calls PUT /module/fua/estado/update/{fuaId} with estadoId', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce(Object.assign(new Response(), { data: {} }));
    const abortController = new AbortController();

    await setFuaEstado(42, 3, abortController);

    expect(mockOpenmrsFetch).toHaveBeenCalledWith(
      '/ws/module/fua/estado/update/42',
      expect.objectContaining({ method: 'PUT', body: { estadoId: 3 } }),
    );
  });
});

describe('cancelFuaRequest', () => {
  it.each([
    { data: [] },
    { data: [{ id: 6, nombre: 'CANCELADO', activo: false }] },
    {
      data: [
        { id: 6, nombre: 'Cancelado' },
        { id: 8, nombre: 'CANCELADO' },
      ],
    },
    {
      data: [
        { id: 6, nombre: 'Cancelado' },
        { id: 6, nombre: 'Otro' },
      ],
    },
  ])('refuses a missing, inactive or ambiguous cancellation state', async (response) => {
    mockOpenmrsFetch.mockResolvedValueOnce(Object.assign(new Response(), response));
    await expect(cancelFuaRequest(7, 'Duplicado', new AbortController())).rejects.toThrow();
    expect(mockOpenmrsFetch).not.toHaveBeenCalledWith('/ws/module/fua/estado/update/7', expect.anything());
  });

  it('uses the active cancellation id from the catalogue and includes the comment', async () => {
    mockOpenmrsFetch.mockResolvedValueOnce(
      Object.assign(new Response(), {
        data: [
          { id: 6, nombre: 'VALIDACION' },
          { id: 17, nombre: 'CANCELADO', activo: true },
        ],
      }),
    );
    mockOpenmrsFetch.mockResolvedValueOnce(Object.assign(new Response(), { data: {} }));
    const abortController = new AbortController();

    await cancelFuaRequest(7, 'Duplicado', abortController);

    expect(mockOpenmrsFetch).toHaveBeenCalledWith(
      '/ws/module/fua/estado/update/7',
      expect.objectContaining({
        method: 'PUT',
        body: { estadoId: 17, comentario: 'Duplicado' },
      }),
    );
  });
});

describe('useFuasByPatient', () => {
  it('calls /module/fua/patient/{patientUuid}', () => {
    mockUseSWR.mockReturnValue({
      data: { data: mockFuaOrders },
      error: null,
      isLoading: false,
      mutate: vi.fn(),
      isValidating: false,
    } as ReturnType<typeof useSWR>);

    renderHook(() => useFuasByPatient('patient-uuid-123'));

    expect(mockUseSWR).toHaveBeenCalledWith('/ws/module/fua/patient/patient-uuid-123', expect.any(Function));
  });

  it('passes null URL when patientUuid is null (skip fetch)', () => {
    mockUseSWR.mockReturnValue({
      data: undefined,
      error: null,
      isLoading: false,
      mutate: vi.fn(),
      isValidating: false,
    } as ReturnType<typeof useSWR>);

    renderHook(() => useFuasByPatient(null));

    expect(mockUseSWR).toHaveBeenCalledWith(null, expect.any(Function));
  });
});
