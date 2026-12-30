import { logError } from '@openmrs/esm-framework';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderWithSwr } from 'test-utils';
import type { BatchCalcularNowResponse, RecalcularAnioResponse, SeriesResponse } from '../api/types';
import ResultadosPage from './ResultadosPage';

vi.mock('../features/indicadores/hooks', async () => ({
  ...(await vi.importActual('../features/indicadores/hooks')),
  useAllIndicadores: vi.fn(),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
  getIndicatorsErrorMessage: vi.fn((_error, fallback) => fallback),
}));

vi.mock('../features/resultados/hooks', async () => ({
  ...(await vi.importActual('../features/resultados/hooks')),
  useResultados: vi.fn(),
  useResultadosSeries: vi.fn(),
  useCalcularAhora: vi.fn(),
  useRecalcularAnio: vi.fn(),
}));

import { notifyError, notifySuccess, useAllIndicadores } from '../features/indicadores/hooks';
import { useCalcularAhora, useRecalcularAnio, useResultados, useResultadosSeries } from '../features/resultados/hooks';

const mockUseAllIndicadores = vi.mocked(useAllIndicadores);
const mockUseResultados = vi.mocked(useResultados);
const mockUseResultadosSeries = vi.mocked(useResultadosSeries);
const mockUseCalcularAhora = vi.mocked(useCalcularAhora);
const mockUseRecalcularAnio = vi.mocked(useRecalcularAnio);
const mockLogError = vi.mocked(logError);

const indicadores = [
  { id: 1, nombre: 'Control prenatal', descripcion: null, activo: true, creado_en: '2026-01-01' },
  { id: 2, nombre: 'Anemia', descripcion: null, activo: true, creado_en: '2026-02-01' },
];

const monthlySeries: SeriesResponse = {
  items: [
    { periodo_label: '2026-01', valor: 100, meses_disponibles: 1, anio: 2026, mes_referencia: '2026-01-01' },
    { periodo_label: '2026-02', valor: 200, meses_disponibles: 1, anio: 2026, mes_referencia: '2026-02-01' },
  ],
  indicador_id: 1,
  anio: 2026,
  granularity: 'mensual',
};

const quarterlySeries: SeriesResponse = {
  items: [
    { periodo_label: 'Q1', valor: 300, meses_disponibles: 3, anio: 2026, trimestre: 1 },
    { periodo_label: 'Q2', valor: 200, meses_disponibles: 2, anio: 2026, trimestre: 2 },
  ],
  indicador_id: 1,
  anio: 2026,
  granularity: 'trimestral',
};

function renderPage() {
  return renderWithSwr(
    <MemoryRouter initialEntries={['/results']}>
      <ResultadosPage />
    </MemoryRouter>,
  );
}

function confirmCalculateNow() {
  fireEvent.click(screen.getByRole('button', { name: /Calcular ahora/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Calcular' }));
}

describe('ResultadosPage series granularity', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockUseAllIndicadores.mockReturnValue({
      data: indicadores,
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    mockUseResultados.mockReturnValue({
      data: { items: [], total: 0, page: 1, size: 10, pages: 0 },
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    mockUseCalcularAhora.mockReturnValue({
      calcularAhora: vi.fn().mockResolvedValue({ calculados: 0, errores: [], total: 0 }),
    });

    mockUseRecalcularAnio.mockReturnValue({
      recalcularAnio: vi.fn().mockResolvedValue({
        anio: 2026,
        indicador_id: null,
        meses_procesados: 12,
        indicadores_considerados: 0,
        recalculados: 0,
        errores: [],
        total: 0,
      }),
    });

    mockUseRecalcularAnio.mockReturnValue({
      recalcularAnio: vi.fn().mockResolvedValue({
        anio: 2026,
        indicador_id: null,
        meses_procesados: 12,
        indicadores_considerados: 0,
        recalculados: 0,
        errores: [],
        total: 0,
      }),
    });
  });

  it('shows prompt to select indicator for series view', () => {
    mockUseResultadosSeries.mockReturnValue({
      data: undefined,
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    renderPage();

    // Initially in "series" (default) mode with no indicator selected
    expect(screen.getByText(/Seleccione un indicador/)).toBeInTheDocument();
  });

  it('preselects the indicator and fetches its series from the ?indicador query parameter', () => {
    mockUseResultadosSeries.mockReturnValue({
      data: monthlySeries,
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    renderWithSwr(
      <MemoryRouter initialEntries={['/results?indicador=1']}>
        <ResultadosPage />
      </MemoryRouter>,
    );

    expect(screen.getByLabelText('Indicador')).toHaveValue('1');
    const lastSeriesParams = mockUseResultadosSeries.mock.calls[mockUseResultadosSeries.mock.calls.length - 1][0];
    expect(lastSeriesParams).toMatchObject({ indicador_id: 1 });
    expect(screen.getByText('2026-01')).toBeInTheDocument();
  });

  it('uses the ?anio query parameter as the series year', () => {
    mockUseResultadosSeries.mockReturnValue({
      data: monthlySeries,
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    renderWithSwr(
      <MemoryRouter initialEntries={['/results?indicador=1&anio=2024']}>
        <ResultadosPage />
      </MemoryRouter>,
    );

    expect(screen.getByLabelText('Año de la serie')).toHaveValue('2024');
    const lastSeriesParams = mockUseResultadosSeries.mock.calls[mockUseResultadosSeries.mock.calls.length - 1][0];
    expect(lastSeriesParams).toMatchObject({ indicador_id: 1, anio: 2024 });
  });

  it('ignores an out-of-range ?anio value and falls back to the current year', () => {
    mockUseResultadosSeries.mockReturnValue({
      data: monthlySeries,
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    renderWithSwr(
      <MemoryRouter initialEntries={['/results?indicador=1&anio=1990']}>
        <ResultadosPage />
      </MemoryRouter>,
    );

    const lastSeriesParams = mockUseResultadosSeries.mock.calls[mockUseResultadosSeries.mock.calls.length - 1][0];
    expect(lastSeriesParams).toMatchObject({ anio: new Date().getFullYear() });
  });

  it('shows the year selector only in the series view and the date filters only in the historical view', () => {
    mockUseResultadosSeries.mockReturnValue({
      data: monthlySeries,
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    renderPage();

    // Series view (default): year selector, no date filters
    expect(screen.getByLabelText('Año de la serie')).toBeInTheDocument();
    expect(screen.queryByLabelText('Desde')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Hasta')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Histórico'));

    // Historical view: date filters, no year selector
    expect(screen.getByLabelText('Desde')).toBeInTheDocument();
    expect(screen.getByLabelText('Hasta')).toBeInTheDocument();
    expect(screen.queryByLabelText('Año de la serie')).not.toBeInTheDocument();
  });

  it('renders monthly series rows with periodo_label and valor columns', () => {
    mockUseResultadosSeries.mockReturnValue({
      data: monthlySeries,
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    renderPage();

    // Select an indicator to trigger series loading
    const select = screen.getByLabelText('Indicador');
    fireEvent.change(select, { target: { value: '1' } });

    // Series table headers should appear
    expect(screen.getByText('Periodo')).toBeInTheDocument();
    expect(screen.getByText('Valor')).toBeInTheDocument();
    expect(screen.getByText('Meses disponibles')).toBeInTheDocument();

    // Monthly rows
    expect(screen.getByText('2026-01')).toBeInTheDocument();
    expect(screen.getByText('2026-02')).toBeInTheDocument();
    // Months available render as "available/total" for the granularity (1/1 monthly)
    expect(screen.getAllByText('1/1')).toHaveLength(2);
  });

  it('switches granularity and shows quarterly rollup rows', async () => {
    let currentData: SeriesResponse = monthlySeries;
    mockUseResultadosSeries.mockImplementation(
      () =>
        ({
          data: currentData,
          error: undefined,
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        }) as never,
    );

    renderPage();

    // Select an indicator
    const indicatorSelect = screen.getByLabelText('Indicador');
    fireEvent.change(indicatorSelect, { target: { value: '1' } });

    // Monthly rows should appear first
    expect(screen.queryByText(/se cuenta en cada uno/)).not.toBeInTheDocument();
    expect(screen.getByText('2026-01')).toBeInTheDocument();
    expect(screen.getByText('2026-02')).toBeInTheDocument();

    // Switch to quarterly
    currentData = quarterlySeries;
    const granularitySelect = screen.getByLabelText('Periodicidad');
    await act(async () => {
      fireEvent.change(granularitySelect, { target: { value: 'trimestral' } });
    });

    // Quarterly rows should now be displayed
    expect(screen.getByText('Trimestre 1')).toBeInTheDocument();
    expect(screen.getByText('Trimestre 2')).toBeInTheDocument();
    // Adding months up is not the same as counting different patients
    expect(screen.getByText(/se cuenta en cada uno/)).toBeInTheDocument();
    // Months available reflect the quarter size (3/3 complete, 2/3 partial)
    expect(screen.getByText('3/3')).toBeInTheDocument();
    expect(screen.getByText('2/3')).toBeInTheDocument();
    // Monthly rows should be gone
    expect(screen.queryByText('2026-01')).not.toBeInTheDocument();
  });

  it('can switch to historical view and back to series', () => {
    mockUseResultadosSeries.mockImplementation(
      () =>
        ({
          data: monthlySeries,
          error: undefined,
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        }) as never,
    );

    renderPage();

    // Select indicator
    const indicatorSelect = screen.getByLabelText('Indicador');
    fireEvent.change(indicatorSelect, { target: { value: '1' } });

    // ContentSwitcher should be visible with both tabs
    expect(screen.getByText('Series temporales')).toBeInTheDocument();
    expect(screen.getByText('Histórico')).toBeInTheDocument();

    // Series data should be visible
    expect(screen.getByText('2026-01')).toBeInTheDocument();

    // Default granularity should be "Mensual" visible in the select
    const granularitySelect = screen.getByLabelText('Periodicidad') as HTMLSelectElement;
    expect(granularitySelect.value).toBe('mensual');
  });

  it('requests include_historicos=true when the historical view is active', () => {
    mockUseResultadosSeries.mockImplementation(
      () =>
        ({
          data: monthlySeries,
          error: undefined,
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        }) as never,
    );

    renderPage();

    // Switch to the historical view
    fireEvent.click(screen.getByText('Histórico'));

    const lastResultadosParams = mockUseResultados.mock.calls[mockUseResultados.mock.calls.length - 1][0];
    expect(lastResultadosParams.include_historicos).toBe(true);
  });
});

describe('ResultadosPage period filters', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockUseAllIndicadores.mockReturnValue({
      data: indicadores,
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    mockUseResultados.mockReturnValue({
      data: { items: [], total: 0, page: 1, size: 10, pages: 0 },
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    mockUseResultadosSeries.mockReturnValue({
      data: undefined,
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    mockUseCalcularAhora.mockReturnValue({
      calcularAhora: vi.fn().mockResolvedValue({ calculados: 0, errores: [], total: 0 }),
    });

    mockUseRecalcularAnio.mockReturnValue({
      recalcularAnio: vi.fn().mockResolvedValue({
        anio: 2026,
        indicador_id: null,
        meses_procesados: 12,
        indicadores_considerados: 0,
        recalculados: 0,
        errores: [],
        total: 0,
      }),
    });
  });

  const setDate = (label: string, value: string) => {
    const input = screen.getByLabelText(label) as HTMLInputElement;
    fireEvent.change(input, { target: { value } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
  };

  // The historical fetch only fires when `viewMode === 'historical'`. The
  // series view (default) passes `null` to `useResultados` so the params
  // object is never built. Switch to historical before asserting params.
  const renderHistoricalPage = () => {
    renderPage();
    fireEvent.click(screen.getByText('Histórico'));
  };

  const lastResultadosParams = () => mockUseResultados.mock.calls[mockUseResultados.mock.calls.length - 1][0];

  it('rejects an inverted period range: shows a message and does not fire the request with it', () => {
    renderHistoricalPage();

    setDate('Desde', '2026-05-01');
    setDate('Hasta', '2026-03-01');

    expect(screen.getByText(/La fecha de inicio debe ser anterior o igual a la fecha de fin/)).toBeInTheDocument();
    expect(lastResultadosParams().periodo_inicio).toBeUndefined();
    expect(lastResultadosParams().periodo_fin).toBeUndefined();
  });

  it('allows an open-ended range with only the start bound set', () => {
    renderHistoricalPage();

    setDate('Desde', '2026-05-01');

    expect(
      screen.queryByText(/La fecha de inicio debe ser anterior o igual a la fecha de fin/),
    ).not.toBeInTheDocument();
    expect(lastResultadosParams().periodo_inicio).toBe('2026-05-01');
    expect(lastResultadosParams().periodo_fin).toBeUndefined();
  });

  it('allows an open-ended range with only the end bound set', () => {
    renderHistoricalPage();

    setDate('Hasta', '2026-03-01');

    expect(
      screen.queryByText(/La fecha de inicio debe ser anterior o igual a la fecha de fin/),
    ).not.toBeInTheDocument();
    expect(lastResultadosParams().periodo_inicio).toBeUndefined();
    expect(lastResultadosParams().periodo_fin).toBe('2026-03-01');
  });

  it('shows the period with the day first and says which result is current', () => {
    mockUseResultados.mockReturnValue({
      data: {
        items: [
          {
            id: 9,
            indicador_id: 1,
            indicador_nombre: 'Control prenatal',
            indicador_version_num: 2,
            periodo_inicio: '2026-01-01',
            periodo_fin: '2026-01-31T00:00:00.000Z',
            valor: 14,
            es_canonico: true,
            calculado_en: '2026-02-01T15:00:00.000Z',
          },
        ],
        total: 1,
        page: 1,
        size: 10,
        pages: 1,
      },
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);
    renderHistoricalPage();

    const table = screen.getByRole('table', { name: 'Resultados de indicadores' });
    // The period is the first and the last day of the month, whatever the time zone.
    const period = within(table).getAllByRole('cell')[1];
    expect(period).toHaveTextContent(/01.*Jan.*2026 – 31.*Jan.*2026/);
    expect(within(table).getAllByRole('cell')[0]).toHaveTextContent('Control prenatalVersión #2');
    expect(within(table).getByRole('columnheader', { name: 'Vigente' })).toBeInTheDocument();
    expect(within(table).getByRole('cell', { name: 'Sí' })).toBeInTheDocument();
  });

  it('clears the error and fires the request once the range becomes valid', () => {
    renderHistoricalPage();

    setDate('Desde', '2026-05-01');
    setDate('Hasta', '2026-03-01');
    expect(screen.getByText(/La fecha de inicio debe ser anterior o igual a la fecha de fin/)).toBeInTheDocument();

    setDate('Hasta', '2026-06-01');
    expect(
      screen.queryByText(/La fecha de inicio debe ser anterior o igual a la fecha de fin/),
    ).not.toBeInTheDocument();
    expect(lastResultadosParams().periodo_inicio).toBe('2026-05-01');
    expect(lastResultadosParams().periodo_fin).toBe('2026-06-01');
  });
});

describe('ResultadosPage calculate / recalculate actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockUseAllIndicadores.mockReturnValue({
      data: indicadores,
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    mockUseResultados.mockReturnValue({
      data: { items: [], total: 0, page: 1, size: 10, pages: 0 },
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    mockUseResultadosSeries.mockReturnValue({
      data: undefined,
      error: undefined,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as never);

    mockUseCalcularAhora.mockReturnValue({
      calcularAhora: vi.fn().mockResolvedValue({ calculados: 2, errores: [], total: 2 }),
    });

    mockUseRecalcularAnio.mockReturnValue({
      recalcularAnio: vi.fn().mockResolvedValue({
        anio: 2026,
        indicador_id: null,
        meses_procesados: 12,
        indicadores_considerados: 2,
        recalculados: 24,
        errores: [],
        total: 24,
      }),
    });
  });

  it('calls calcularAhora hook and shows success notification on success', async () => {
    const calcularMock = vi.fn().mockResolvedValue({ calculados: 2, errores: [], total: 2 });
    mockUseCalcularAhora.mockReturnValue({ calcularAhora: calcularMock });

    renderPage();

    await act(async () => {
      confirmCalculateNow();
    });

    expect(calcularMock).toHaveBeenCalledTimes(1);
    expect(notifySuccess).toHaveBeenCalled();
  });

  it('starts only one batch calculation while the POST is pending', async () => {
    let resolveCalculation!: (value: BatchCalcularNowResponse) => void;
    const calcularMock = vi.fn(
      () =>
        new Promise<BatchCalcularNowResponse>((resolve) => {
          resolveCalculation = resolve;
        }),
    );
    mockUseCalcularAhora.mockReturnValue({ calcularAhora: calcularMock });
    renderPage();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Calcular ahora/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Calcular' }));
      fireEvent.click(screen.getByRole('button', { name: 'Calcular' }));
    });

    expect(calcularMock).toHaveBeenCalledTimes(1);
    await act(async () => resolveCalculation({ calculados: 1, errores: [], total: 1 }));
  });

  it('shows summary with partial-errors language when the response has errors', async () => {
    mockUseCalcularAhora.mockReturnValue({
      calcularAhora: vi.fn().mockResolvedValue({
        calculados: 1,
        errores: [{ indicador_id: 2, indicador_nombre: 'Anemia', error: 'boom' }],
        total: 2,
      }),
    });

    renderPage();

    await act(async () => {
      confirmCalculateNow();
    });

    expect(notifySuccess).toHaveBeenCalled();
    // The page should render a warning notification with the partial-error subtitle
    expect(screen.getByText(/1 de 2 calculados/)).toBeInTheDocument();
    expect(screen.getByText('(2): No se pudo calcular este indicador.')).toBeInTheDocument();
    expect(screen.queryByText(/boom/)).not.toBeInTheDocument();
    expect(mockLogError).toHaveBeenCalledTimes(1);
  });

  it('treats total-failure (0 calculated, all errored) as an error toast and an error notification', async () => {
    mockUseCalcularAhora.mockReturnValue({
      calcularAhora: vi.fn().mockResolvedValue({
        calculados: 0,
        errores: [
          { indicador_id: 1, indicador_nombre: 'Control prenatal', error: 'timeout' },
          { indicador_id: 2, indicador_nombre: 'Anemia', error: 'boom' },
        ],
        total: 2,
      }),
    });

    renderPage();

    await act(async () => {
      confirmCalculateNow();
    });

    expect(notifyError).toHaveBeenCalled();
    expect(notifySuccess).not.toHaveBeenCalled();
    // The on-page summary should also use the error variant subtitle.
    expect(screen.getByText(/0 de 2 calculados, todos con error/)).toBeInTheDocument();
    expect(screen.getByText('(1): No se pudo calcular este indicador.')).toBeInTheDocument();
    expect(screen.getByText('(2): No se pudo calcular este indicador.')).toBeInTheDocument();
    expect(screen.queryByText(/timeout|boom/)).not.toBeInTheDocument();
    expect(mockLogError).toHaveBeenCalledTimes(1);
  });

  it('shows error notification when calcularAhora hook rejects', async () => {
    mockUseCalcularAhora.mockReturnValue({
      calcularAhora: vi.fn().mockRejectedValue(new Error('Network Error')),
    });

    renderPage();

    await act(async () => {
      confirmCalculateNow();
    });

    expect(notifyError).toHaveBeenCalledWith('No se pudieron calcular los indicadores.');
  });

  it('opens the recalculate-year modal when clicking the secondary action', () => {
    renderPage();

    const recalcButton = screen.getByRole('button', { name: /Recalcular año/ });
    fireEvent.click(recalcButton);

    // The Carbon modal renders a heading matching the title
    expect(screen.getByRole('heading', { name: /Recalcular año/ })).toBeInTheDocument();
    // Confirm/Cancel buttons should be visible
    expect(screen.getByRole('button', { name: 'Confirmar' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('dialog', { name: 'Recalcular año' })).getByRole('button', { name: 'Cancelar' }),
    ).toBeInTheDocument();
  });

  it('submits recalcularAnio with the selected year when confirming the modal', async () => {
    const recalcMock = vi.fn().mockResolvedValue({
      anio: 2025,
      indicador_id: null,
      meses_procesados: 12,
      indicadores_considerados: 2,
      recalculados: 24,
      errores: [],
      total: 24,
    });
    mockUseRecalcularAnio.mockReturnValue({ recalcularAnio: recalcMock });

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Recalcular año/ }));

    // Find the NumberInput and set it to 2025
    const yearInput = screen.getByLabelText('Año') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(yearInput, { target: { value: '2025' } });
    });
    expect(yearInput.value).toBe('2025');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirmar/ }));
    });

    expect(recalcMock).toHaveBeenCalledWith({ anio: 2025 });
    expect(notifySuccess).toHaveBeenCalled();
  });

  it('starts only one annual recalculation while the POST is pending', async () => {
    let resolveRecalculation!: (value: RecalcularAnioResponse) => void;
    const recalcMock = vi.fn(
      () =>
        new Promise<RecalcularAnioResponse>((resolve) => {
          resolveRecalculation = resolve;
        }),
    );
    mockUseRecalcularAnio.mockReturnValue({ recalcularAnio: recalcMock });
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Recalcular año/ }));
    const confirm = screen.getByRole('button', { name: /Confirmar/ });

    act(() => {
      fireEvent.click(confirm);
      fireEvent.click(confirm);
    });

    expect(recalcMock).toHaveBeenCalledTimes(1);
    await act(async () =>
      resolveRecalculation({
        anio: new Date().getFullYear(),
        indicador_id: null,
        meses_procesados: 12,
        indicadores_considerados: 1,
        recalculados: 12,
        errores: [],
        total: 12,
      }),
    );
  });

  it('scopes the recalculate to the selected indicator when one is set', async () => {
    const recalcMock = vi.fn().mockResolvedValue({
      anio: 2025,
      indicador_id: 1,
      meses_procesados: 12,
      indicadores_considerados: 1,
      recalculados: 12,
      errores: [],
      total: 12,
    });
    mockUseRecalcularAnio.mockReturnValue({ recalcularAnio: recalcMock });

    renderPage();

    // Select an indicator first
    const indicatorSelect = screen.getByLabelText('Indicador');
    fireEvent.change(indicatorSelect, { target: { value: '1' } });

    fireEvent.click(screen.getByRole('button', { name: /Recalcular año/ }));

    const yearInput = screen.getByLabelText('Año') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(yearInput, { target: { value: '2025' } });
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirmar/ }));
    });

    expect(recalcMock).toHaveBeenCalledWith({ anio: 2025, indicador_id: 1 });
  });

  it('rejects a future year and does not call the hook', async () => {
    const recalcMock = vi.fn();
    mockUseRecalcularAnio.mockReturnValue({ recalcularAnio: recalcMock });

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Recalcular año/ }));

    const futureYear = new Date().getFullYear() + 5;
    const yearInput = screen.getByLabelText('Año') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(yearInput, { target: { value: String(futureYear) } });
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirmar/ }));
    });

    expect(recalcMock).not.toHaveBeenCalled();
    expect(notifyError).not.toHaveBeenCalled();
    // Modal should still be open
    expect(screen.getByRole('heading', { name: /Recalcular año/ })).toBeInTheDocument();
  });

  it('renders annual recalc summary with failed indicator details (including mes) on partial errors', async () => {
    const recalcMock = vi.fn().mockResolvedValue({
      anio: 2025,
      indicador_id: null,
      meses_procesados: 12,
      indicadores_considerados: 2,
      recalculados: 23,
      errores: [
        {
          indicador_id: 2,
          indicador_nombre: 'Anemia',
          mes: 3,
          error: 'timeout',
        },
      ],
      total: 24,
    });
    mockUseRecalcularAnio.mockReturnValue({ recalcularAnio: recalcMock });

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Recalcular año/ }));

    const yearInput = screen.getByLabelText('Año') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(yearInput, { target: { value: '2025' } });
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirmar/ }));
    });

    expect(notifySuccess).toHaveBeenCalled();
    expect(screen.getByText(/2025: 23 recalculados, 1 con error/)).toBeInTheDocument();
    // Failed indicator details should include the mes
    expect(
      screen.getByText('(2, mes 3): No se pudo recalcular este indicador para el mes indicado.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/timeout/)).not.toBeInTheDocument();
    expect(mockLogError).toHaveBeenCalledTimes(1);
  });

  it('treats annual recalc total-failure (0 recalculated, all errored) as an error toast', async () => {
    const recalcMock = vi.fn().mockResolvedValue({
      anio: 2025,
      indicador_id: null,
      meses_procesados: 12,
      indicadores_considerados: 2,
      recalculados: 0,
      // All items failed — errores.length equals total so the page classifies this as total failure
      errores: [
        { indicador_id: 1, indicador_nombre: 'Control prenatal', mes: 1, error: 'timeout' },
        { indicador_id: 2, indicador_nombre: 'Anemia', mes: 1, error: 'timeout' },
      ],
      total: 2,
    });
    mockUseRecalcularAnio.mockReturnValue({ recalcularAnio: recalcMock });

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Recalcular año/ }));

    const yearInput = screen.getByLabelText('Año') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(yearInput, { target: { value: '2025' } });
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirmar/ }));
    });

    expect(notifyError).toHaveBeenCalled();
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(screen.getByText(/2025: 0 recalculados, todos con error/)).toBeInTheDocument();
  });

  it('treats annual recalc total-failure (0 recalculated, errores.length < total) as an error toast', async () => {
    // The backend's `total` represents attempted recalculations (e.g. months
    // × indicators) while `errores` may report only a subset. The page must
    // classify 0 recalculated + any error + non-empty total as total failure
    // even when errores.length is well below total.
    const recalcMock = vi.fn().mockResolvedValue({
      anio: 2025,
      indicador_id: null,
      meses_procesados: 12,
      indicadores_considerados: 2,
      recalculados: 0,
      errores: [{ indicador_id: 1, indicador_nombre: 'Control prenatal', mes: 1, error: 'timeout' }],
      total: 24,
    });
    mockUseRecalcularAnio.mockReturnValue({ recalcularAnio: recalcMock });

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Recalcular año/ }));

    const yearInput = screen.getByLabelText('Año') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(yearInput, { target: { value: '2025' } });
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Confirmar/ }));
    });

    expect(notifyError).toHaveBeenCalled();
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(screen.getByText(/2025: 0 recalculados, todos con error/)).toBeInTheDocument();
  });

  it('treats calculate-now total-failure (0 calculated, errores.length < total) as an error toast', async () => {
    // Same safer rule applied to calculate-now: 0 successes + at least one
    // error on a non-empty batch is total failure, even when the backend
    // reports fewer errors than total.
    const calcularMock = vi.fn().mockResolvedValue({
      calculados: 0,
      errores: [{ indicador_id: 1, indicador_nombre: 'Control prenatal', error: 'timeout' }],
      total: 5,
    });
    mockUseCalcularAhora.mockReturnValue({ calcularAhora: calcularMock });

    renderPage();

    await act(async () => {
      confirmCalculateNow();
    });

    expect(notifyError).toHaveBeenCalled();
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(screen.getByText(/0 de 5 calculados, todos con error/)).toBeInTheDocument();
    expect(screen.getByText('(1): No se pudo calcular este indicador.')).toBeInTheDocument();
    expect(screen.queryByText(/timeout/)).not.toBeInTheDocument();
  });

  it('opens the calculate-now confirmation and does not call the hook when cancelled', async () => {
    const calcularMock = vi.fn();
    mockUseCalcularAhora.mockReturnValue({ calcularAhora: calcularMock });

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: /Calcular ahora/ }));
    expect(screen.getByRole('heading', { name: /Calcular ahora/ })).toBeInTheDocument();
    expect(screen.getByText(/Esta acción calculará los indicadores activos/)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('dialog', { name: 'Calcular ahora' })).getByRole('button', { name: 'Cancelar' }),
      );
    });

    expect(calcularMock).not.toHaveBeenCalled();
  });

  it('closes the recalculate-year modal via Cancel without calling the hook', async () => {
    const recalcMock = vi.fn();
    mockUseRecalcularAnio.mockReturnValue({ recalcularAnio: recalcMock });

    renderPage();

    // Open the modal
    fireEvent.click(screen.getByRole('button', { name: /Recalcular año/ }));
    expect(screen.getByRole('heading', { name: /Recalcular año/ })).toBeInTheDocument();

    // Click Cancel
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('dialog', { name: 'Recalcular año' })).getByRole('button', { name: 'Cancelar' }),
      );
    });

    // The hook must NOT have been called
    expect(recalcMock).not.toHaveBeenCalled();
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(notifyError).not.toHaveBeenCalled();
    // Carbon Modal keeps the heading in the DOM but removes the `is-visible`
    // class from its `.cds--modal` container when closed, so the dialog is
    // no longer presented to the user.
    const modal = document.querySelector('.cds--modal');
    expect(modal).not.toBeNull();
    expect(modal?.classList.contains('is-visible')).toBe(false);
  });
});
