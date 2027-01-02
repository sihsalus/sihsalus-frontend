import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderWithSwr } from 'test-utils';
import type { IndicadorMeta, IndicadorMetaCreatePayload } from '../api/types';
import { notifyError, notifySuccess, useAllIndicadores } from '../features/indicadores/hooks';
import { useDeleteMeta, useMetaByIndicator, useUpsertMeta } from '../features/metas/hooks';
import MetasPage from './MetasPage';

vi.mock('../features/indicadores/hooks', () => ({
  getIndicatorsErrorMessage: vi.fn((_error, fallback) => fallback),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
  useAllIndicadores: vi.fn(),
}));

vi.mock('../features/metas/hooks', () => ({
  useMetaByIndicator: vi.fn(),
  useUpsertMeta: vi.fn(),
  useDeleteMeta: vi.fn(),
}));

vi.mock('../components/MetaFormModal', () => ({
  default: ({
    initialMeta,
    onSubmit,
  }: {
    initialMeta?: IndicadorMeta | null;
    onSubmit: (payload: IndicadorMetaCreatePayload, indicatorId: number) => Promise<void>;
  }) => (
    <div role="dialog" aria-label={initialMeta ? 'Editar meta' : 'Nueva meta'}>
      <button
        type="button"
        onClick={() => onSubmit({ indicador_version_id: 11, anio: 2026, valor_meta: 1500 }, 1)}
      >
        Guardar meta de prueba
      </button>
    </div>
  ),
}));

const mockUseAllIndicadores = vi.mocked(useAllIndicadores);
const mockUseMetaByIndicator = vi.mocked(useMetaByIndicator);
const mockUseUpsertMeta = vi.mocked(useUpsertMeta);
const mockUseDeleteMeta = vi.mocked(useDeleteMeta);

const sampleMeta: IndicadorMeta = {
  id: 1,
  indicador_version_id: 11,
  anio: 2026,
  valor_meta: 1500,
  creado_en: '2026-01-01',
  indicador_nombre: 'Control prenatal',
  version_numero: 2,
};

function renderPage() {
  return renderWithSwr(
    <MemoryRouter initialEntries={['/metas']}>
      <MetasPage />
    </MemoryRouter>,
  );
}

async function selectIndicator(container: HTMLElement) {
  const input = container.querySelector('#meta-filter-indicator') as HTMLInputElement;
  fireEvent.input(input, { target: { value: 'Control prenatal' } });
  await act(async () => fireEvent.click(screen.getByText('Control prenatal')));
}

describe('MetasPage', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mockUseAllIndicadores.mockReturnValue({
      data: [
        {
          id: 1,
          nombre: 'Control prenatal',
          descripcion: null,
          activo: true,
          creado_en: '2026-01-01',
        },
      ],
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    mockUseMetaByIndicator.mockReturnValue({
      data: sampleMeta,
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    mockUseUpsertMeta.mockReturnValue({ upsertMeta: vi.fn().mockResolvedValue(undefined) });
    mockUseDeleteMeta.mockReturnValue({ deleteMeta: vi.fn().mockResolvedValue(undefined) });
  });

  it.each([
    { isLoading: true, error: undefined },
    { isLoading: false, error: new Error('Synthetic catalogue failure') },
  ])('renders safely without catalogue data: $isLoading', ({ isLoading, error }) => {
    mockUseAllIndicadores.mockReturnValue({
      data: undefined,
      isLoading,
      error,
      isError: Boolean(error),
      refetch: vi.fn(),
    });
    renderPage();
    expect(screen.getByRole('combobox', { name: 'Indicador' })).toBeDisabled();
    if (error) expect(screen.getByText('No se pudieron cargar los indicadores.')).toBeInTheDocument();
    else expect(screen.getByText('Cargando indicadores...')).toBeInTheDocument();
  });

  it('requires an indicator and year lookup instead of requesting a nonexistent global list', () => {
    renderPage();

    expect(screen.getByText(/Seleccione un indicador y un año/i)).toBeInTheDocument();
    expect(mockUseMetaByIndicator).toHaveBeenCalledWith(null, null);
  });

  it('defaults to the current year and renders the meta for a selected previous year', async () => {
    mockUseMetaByIndicator.mockImplementation((id, year) => ({
      data: id === 1 && year === sampleMeta.anio ? sampleMeta : null,
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    }));
    vi.setSystemTime(new Date(2027, 0, 1, 12));
    try {
      const { container } = renderPage();
      await selectIndicator(container);
      expect(mockUseMetaByIndicator).toHaveBeenLastCalledWith(1, 2027);
      expect(screen.queryByText('1500')).not.toBeInTheDocument();

      fireEvent.change(screen.getByRole('spinbutton', { name: 'Año' }), { target: { value: '2026' } });
      expect(mockUseMetaByIndicator).toHaveBeenLastCalledWith(1, 2026);
      expect(screen.getByText('1500')).toBeInTheDocument();
      expect(screen.getByText('2')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows an unconfigured state for a 404-normalized null result', async () => {
    mockUseMetaByIndicator.mockReturnValue({
      data: null,
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    const { container } = renderPage();
    await selectIndicator(container);

    expect(screen.getByText(/No hay una meta configurada/i)).toBeInTheDocument();
  });

  it('shows a stable Spanish error for a 500 instead of an empty state or technical detail', async () => {
    mockUseMetaByIndicator.mockReturnValue({
      data: undefined,
      error: new Error('SQL connection refused'),
      isLoading: false,
      isError: true,
      refetch: vi.fn(),
    });
    const { container } = renderPage();
    await selectIndicator(container);

    expect(screen.getByText('No se pudo consultar la meta.')).toBeInTheDocument();
    expect(screen.queryByText('SQL connection refused')).not.toBeInTheDocument();
    expect(screen.queryByText(/No hay una meta configurada/i)).not.toBeInTheDocument();
  });

  it('opens the create modal without claiming a save', async () => {
    renderPage();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /Nueva meta/i })));

    expect(screen.getByRole('dialog', { name: 'Nueva meta' })).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('saves only once while the PUT request is pending', async () => {
    let resolveUpsert!: () => void;
    const pendingUpsert = new Promise<void>((resolve) => {
      resolveUpsert = resolve;
    });
    const upsertMeta = vi.fn(async (payload: IndicadorMetaCreatePayload) => {
      await pendingUpsert;
      return { id: 1, ...payload, creado_en: '2026-01-01' };
    });
    mockUseUpsertMeta.mockReturnValue({ upsertMeta });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Nueva meta/i }));

    const save = screen.getByRole('button', { name: /Guardar meta de prueba/i });
    fireEvent.click(save);
    fireEvent.click(save);

    expect(upsertMeta).toHaveBeenCalledTimes(1);
    expect(notifySuccess).not.toHaveBeenCalled();
    await act(async () => resolveUpsert());
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Meta guardada'));
  });

  it.each([
    ['HTTP 422', { response: { status: 422 } }],
    ['HTTP 500', { response: { status: 500 } }],
    ['un error de red', new TypeError('Failed to fetch')],
  ])('does not report a saved meta after %s', async (_scenario, error) => {
    mockUseUpsertMeta.mockReturnValue({ upsertMeta: vi.fn().mockRejectedValue(error) });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Nueva meta/i }));

    await act(async () => fireEvent.click(screen.getByRole('button', { name: /Guardar meta de prueba/i })));

    expect(notifySuccess).not.toHaveBeenCalled();
    expect(notifyError).toHaveBeenCalledWith('No se pudo guardar la meta.');
  });

  it('calls the real delete hook and reports success only after it resolves', async () => {
    const deleteMeta = vi.fn().mockResolvedValue(undefined);
    mockUseDeleteMeta.mockReturnValue({ deleteMeta });
    const { container } = renderPage();
    await selectIndicator(container);
    await act(async () => fireEvent.click(screen.getAllByRole('button', { name: /Eliminar$/ })[0]));
    const confirmButtons = screen.getAllByRole('button', { name: /Eliminar$/ });
    await act(async () => fireEvent.click(confirmButtons[confirmButtons.length - 1]));

    expect(deleteMeta).toHaveBeenCalledWith(11, 2026);
    expect(notifySuccess).toHaveBeenCalledWith('Meta eliminada');
  });

  it.each([422, 500])('does not report success when delete fails with HTTP %s', async (status) => {
    const error = { response: { status } };
    mockUseDeleteMeta.mockReturnValue({ deleteMeta: vi.fn().mockRejectedValue(error) });
    const { container } = renderPage();
    await selectIndicator(container);
    await act(async () => fireEvent.click(screen.getAllByRole('button', { name: /Eliminar$/ })[0]));
    const confirmButtons = screen.getAllByRole('button', { name: /Eliminar$/ });
    await act(async () => fireEvent.click(confirmButtons[confirmButtons.length - 1]));

    expect(notifySuccess).not.toHaveBeenCalled();
    expect(notifyError).toHaveBeenCalledWith('No se pudo eliminar la meta.');
  });

  it('calls delete only once while the request is pending', async () => {
    let resolveDelete!: () => void;
    const deleteMeta = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveDelete = resolve;
        }),
    );
    mockUseDeleteMeta.mockReturnValue({ deleteMeta });
    const { container } = renderPage();
    await selectIndicator(container);
    fireEvent.click(screen.getAllByRole('button', { name: /Eliminar$/ })[0]);
    const confirmButtons = screen.getAllByRole('button', { name: /Eliminar$/ });
    const confirm = confirmButtons[confirmButtons.length - 1];

    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(deleteMeta).toHaveBeenCalledTimes(1);
    expect(notifySuccess).not.toHaveBeenCalled();
    await act(async () => resolveDelete());
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Meta eliminada'));
  });
});
