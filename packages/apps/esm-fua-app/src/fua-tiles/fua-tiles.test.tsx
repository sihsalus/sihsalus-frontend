import { render, screen } from '@testing-library/react';

import type { MockedFunction } from 'vitest';
import useFuaFormats from '../hooks/useFuaFormats';
import { useFuaEstados, useFuaRequests } from '../hooks/useFuaRequests';
import { useVisits } from '../hooks/useVisit';

import AllFuaRequestsTile from './all-fua-requests-tile.component';
import CompletedFuaRequestsTile from './completed-fua-requests-tile.component';
import EnviadoFuaRequestsTile from './enviado-fua-requests-tile.component';
import InProgressFuaRequestsTile from './in-progress-fua-requests-tile.component';

vi.mock('../hooks/useFuaRequests');
vi.mock('../hooks/useFuaFormats');
vi.mock('../hooks/useVisit');

const mockUseFuaRequests = useFuaRequests as MockedFunction<typeof useFuaRequests>;
const mockUseFuaFormats = useFuaFormats as MockedFunction<typeof useFuaFormats>;
const mockUseVisits = useVisits as MockedFunction<typeof useVisits>;

const makeMockOrders = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    uuid: `fua-${i}`,
    id: i,
    visitUuid: `visit-${i}`,
    name: `FUA ${i}`,
    payload: '{}',
    fuaEstado: { uuid: `e-${i}`, id: 1, nombre: 'Pendiente' },
    fechaCreacion: Date.now(),
    fechaActualizacion: Date.now(),
  }));

describe('AllFuaRequestsTile', () => {
  it('renders total count', () => {
    mockUseFuaRequests.mockReturnValue({
      fuaOrders: makeMockOrders(7),
      hasLoadedRequests: true,
      isLoading: false,
      isError: null,
      mutate: vi.fn(),
      isValidating: false,
    });
    render(<AllFuaRequestsTile />);
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(screen.getByText('FUAs Solicitados')).toBeInTheDocument();
  });
});

describe('InProgressFuaRequestsTile', () => {
  it('renders in-progress count', () => {
    mockUseVisits.mockReturnValue({
      visits: Array.from({ length: 3 }, (_, i) => ({
        patient: { person: { names: [{ display: `Paciente ${i}` }] } },
        location: { display: 'Area' },
        startDatetime: '2026-04-28T14:10:41.000+0000',
      })),
      hasLoadedVisits: true,
      isLoading: false,
      isError: null,
      mutate: vi.fn(),
      isValidating: false,
    });
    render(<InProgressFuaRequestsTile />);
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Visitas')).toBeInTheDocument();
  });

  it('uses the visits hook', () => {
    mockUseVisits.mockReturnValue({
      visits: [],
      hasLoadedVisits: true,
      isLoading: false,
      isError: null,
      mutate: vi.fn(),
      isValidating: false,
    });
    render(<InProgressFuaRequestsTile />);
    expect(mockUseVisits).toHaveBeenCalled();
  });
});

describe('CompletedFuaRequestsTile', () => {
  it('renders completed count', () => {
    mockUseFuaFormats.mockReturnValue({
      fuaFormats: Array.from({ length: 12 }, (_, i) => ({
        id: i,
        uuid: `format-${i}`,
        createdBy: 'admin',
        updatedBy: null,
        active: true,
        inactiveBy: null,
        inactiveAt: null,
        inactiveReason: null,
        codeName: `FORMAT-${i}`,
        versionTag: 'v1',
        versionNumber: 1,
        name: `Formato ${i}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })),
      isLoading: false,
      isError: null,
      mutate: vi.fn(),
      isValidating: false,
    });
    render(<CompletedFuaRequestsTile />);
    expect(screen.getByText('12')).toBeInTheDocument();
  });
});

describe('EnviadoFuaRequestsTile', () => {
  const sent = { uuid: 'sent', id: 20, nombre: 'ENVIADO A SETI-SIS', activo: true };

  const catalogue = {
    estados: [sent],
    isLoading: false,
    isError: undefined,
    isValidating: false,
    mutate: vi.fn(),
  };

  beforeEach(() => {
    vi.mocked(useFuaEstados).mockReturnValue(catalogue);
    mockUseFuaRequests.mockReturnValue({
      fuaOrders: [],
      hasLoadedRequests: true,
      isLoading: false,
      isError: undefined,
      mutate: vi.fn(),
      isValidating: false,
    });
  });

  it.each([
    { reason: 'only issued', states: [{ ...sent, id: 5, nombre: 'EMITIDO' }] },
    { reason: 'inactive', states: [{ ...sent, activo: false }] },
    { reason: 'ambiguous', states: [sent, { ...sent, id: 21, uuid: 'another' }] },
    { reason: 'empty', states: [] },
  ])('does not imply zero submissions when the status is $reason', ({ states }) => {
    vi.mocked(useFuaEstados).mockReturnValue({ ...catalogue, estados: states });
    render(<EnviadoFuaRequestsTile />);
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('does not present a stale count if the status catalogue fails to refresh', () => {
    vi.mocked(useFuaEstados).mockReturnValue({ ...catalogue, isError: new Error('503') });
    render(<EnviadoFuaRequestsTile />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('keeps a real zero if the status is configured and the list is empty', () => {
    render(<EnviadoFuaRequestsTile />);
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('renders enviado count', () => {
    mockUseFuaRequests.mockReturnValue({
      fuaOrders: makeMockOrders(5),
      hasLoadedRequests: true,
      isLoading: false,
      isError: null,
      mutate: vi.fn(),
      isValidating: false,
    });
    render(<EnviadoFuaRequestsTile />);
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('Enviados a SETI-SIS')).toBeInTheDocument();
  });

  it('does not say zero when the figure could not be read', () => {
    mockUseFuaRequests.mockReturnValue({
      fuaOrders: [],
      hasLoadedRequests: false,
      isLoading: false,
      isError: new Error('502'),
      mutate: vi.fn(),
      isValidating: false,
    });
    render(<EnviadoFuaRequestsTile />);
    expect(screen.queryByText('0')).not.toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('passes status ENVIADO to hook', () => {
    mockUseFuaRequests.mockReturnValue({
      fuaOrders: [],
      hasLoadedRequests: true,
      isLoading: false,
      isError: null,
      mutate: vi.fn(),
      isValidating: false,
    });
    render(<EnviadoFuaRequestsTile />);
    expect(mockUseFuaRequests).toHaveBeenCalledWith(expect.objectContaining({ status: 'ENVIADO' }));
  });
});
