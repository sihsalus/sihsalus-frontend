import { act, fireEvent, render, screen } from '@testing-library/react';
import type { IndicadorUpdatePayload } from '../api/types';
import IndicadorForm from './IndicadorForm';

vi.mock('../features/indicadores/hooks', async () => {
  const actual = await vi.importActual<typeof import('../features/indicadores/hooks')>('../features/indicadores/hooks');
  return {
    ...actual,
    useEncounterTypeSearch: vi.fn((query: string) => ({
      data: query.trim().toLowerCase().includes('cred') ? [{ uuid: 'enc-cred-neonato', display: 'CRED Neonato' }] : [],
      error: undefined,
      isLoading: false,
    })),
  };
});

describe('IndicadorForm metadata contract', () => {
  const editInitialMetadata: Pick<IndicadorUpdatePayload, 'nombre' | 'descripcion'> = {
    nombre: 'Indicador de prueba',
    descripcion: 'Descripción de prueba',
  };

  it('does not render an unsupported activo toggle in edit mode', () => {
    render(<IndicadorForm mode="edit" initialMetadata={editInitialMetadata} onSubmit={vi.fn()} />);

    expect(screen.queryByRole('switch', { name: /activo|inactivo/i })).not.toBeInTheDocument();
  });

  it('does NOT render activo Toggle in create mode', () => {
    render(<IndicadorForm mode="create" onSubmit={vi.fn()} />);

    expect(screen.queryByRole('switch', { name: 'Activo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Inactivo' })).not.toBeInTheDocument();
  });

  it('submits only metadata supported by PUT /indicadores/:id', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);

    render(<IndicadorForm mode="edit" initialMetadata={editInitialMetadata} onSubmit={onSubmit} />);

    const submitButton = screen.getByRole('button', { name: 'Guardar' });
    await act(async () => {
      fireEvent.click(submitButton);
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const submittedPayload = onSubmit.mock.calls[0][0];
    expect(submittedPayload.metadata).toMatchObject({
      nombre: 'Indicador de prueba',
      descripcion: 'Descripción de prueba',
    });
    expect(submittedPayload.metadata).not.toHaveProperty('activo');
    // Edit mode should NOT include definicion
    expect(submittedPayload.definicion).toBeUndefined();
  });
});

describe('IndicadorForm periodo removal', () => {
  it('does NOT render periodo Select in create mode', () => {
    render(<IndicadorForm mode="create" onSubmit={vi.fn()} />);

    // The "Periodo" label should not appear anywhere in the form
    expect(screen.queryByText('Periodo')).not.toBeInTheDocument();
    // The periodo select items from the legacy UI should not be present
    expect(screen.queryByText('Mes actual')).not.toBeInTheDocument();
    expect(screen.queryByText('Trimestre actual')).not.toBeInTheDocument();
    expect(screen.queryByText('Semestre actual')).not.toBeInTheDocument();
    expect(screen.queryByText('Año actual')).not.toBeInTheDocument();
  });

  it('does NOT render periodo Select in version mode', () => {
    render(<IndicadorForm mode="version" initialMetadata={{ nombre: 'Test', descripcion: null }} onSubmit={vi.fn()} />);

    expect(screen.queryByText('Periodo')).not.toBeInTheDocument();
  });

  it('does NOT include periodo in built definicion when submitted', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);

    render(<IndicadorForm mode="create" onSubmit={onSubmit} />);

    const nombreInput = screen.getByLabelText('Nombre');
    await act(async () => {
      fireEvent.change(nombreInput, { target: { value: 'Test' } });
    });

    const submitButton = screen.getByRole('button', { name: 'Guardar' });
    await act(async () => {
      fireEvent.click(submitButton);
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const submittedPayload = onSubmit.mock.calls[0][0];
    // The definicion must NOT contain periodo
    expect(submittedPayload.definicion).toBeDefined();
    expect(submittedPayload.definicion).not.toHaveProperty('periodo');
    expect(submittedPayload.definicion.tipo).toBe('conteo_atenciones');
  });
});

describe('IndicadorForm reportes-sql contract', () => {
  it('omits an empty evento instead of sending null', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<IndicadorForm mode="create" onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Indicador sin filtros' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' })));

    expect(onSubmit.mock.calls[0][0].definicion).not.toHaveProperty('evento');
  });

  it('serializes each selected order as a concepto_uuid item', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <IndicadorForm
        mode="create"
        defaultValues={{
          nombre: 'Indicador con órdenes',
          filtroClinico: 'ordenes',
          selectedOrdenes: [
            { uuid: 'order-a', display: 'Orden A' },
            { uuid: 'order-b', display: 'Orden B' },
          ],
        }}
        onSubmit={onSubmit}
      />,
    );

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' })));

    expect(onSubmit.mock.calls[0][0].definicion.evento.ordenes).toEqual([
      { concepto_uuid: 'order-a' },
      { concepto_uuid: 'order-b' },
    ]);
  });

  it.each([
    ['mínima', 'Desde (años)', 'Desde (meses)'],
    ['máxima', 'Menos de (años)', 'Hasta (días)'],
  ])('rejects more than one unit for the %s age bound', async (_bound, firstLabel, secondLabel) => {
    const onSubmit = vi.fn();
    render(<IndicadorForm mode="create" defaultValues={{ nombre: 'Edad inválida' }} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText(firstLabel), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(secondLabel), { target: { value: '2' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' })));

    expect(screen.getByText(/^Ingrese la edad .* en una sola unidad/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejects fractional and negative age values before calling the backend', async () => {
    const onSubmit = vi.fn();
    render(<IndicadorForm mode="create" defaultValues={{ nombre: 'Edad inválida' }} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText('Desde (días)'), { target: { value: '-1' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' })));

    expect(screen.getByText(/enteros mayores o iguales a 0/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejects min age greater than max age when both use the same unit', async () => {
    const onSubmit = vi.fn();
    render(<IndicadorForm mode="create" defaultValues={{ nombre: 'Rango invertido' }} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText('Desde (años)'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Menos de (años)'), { target: { value: '5' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' })));

    expect(screen.getByText(/no se contaría a nadie/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejects min age greater than max age across different units (months vs years)', async () => {
    const onSubmit = vi.fn();
    render(<IndicadorForm mode="create" defaultValues={{ nombre: 'Rango invertido mixto' }} onSubmit={onSubmit} />);

    // 72 months (≈2160 days) > 1 year (365 days) → inverted range
    fireEvent.change(screen.getByLabelText('Desde (meses)'), { target: { value: '72' } });
    fireEvent.change(screen.getByLabelText('Menos de (años)'), { target: { value: '1' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' })));

    expect(screen.getByText(/no se contaría a nadie/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each([
    ['5 años y menos de 5 años', 'Desde (años)', '5', 'Menos de (años)', '5'],
    ['12 meses y menos de 1 año', 'Desde (meses)', '12', 'Menos de (años)', '1'],
  ])('rejects a range that counts nobody: %s', async (_range, minLabel, min, maxLabel, max) => {
    const onSubmit = vi.fn();
    render(<IndicadorForm mode="create" defaultValues={{ nombre: 'Rango vacío' }} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText(minLabel), { target: { value: min } });
    fireEvent.change(screen.getByLabelText(maxLabel), { target: { value: max } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' })));

    expect(screen.getByText(/no se contaría a nadie/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('accepts a single day, because the maximum in days is included', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<IndicadorForm mode="create" defaultValues={{ nombre: 'Un solo día' }} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText('Desde (días)'), { target: { value: '28' } });
    fireEvent.change(screen.getByLabelText('Hasta (días)'), { target: { value: '28' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' })));

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('accepts min age less than max age across different units (months vs years)', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<IndicadorForm mode="create" defaultValues={{ nombre: 'Rango válido mixto' }} onSubmit={onSubmit} />);

    // 6 months (≈180 days) < 6 years (2190 days) → valid
    fireEvent.change(screen.getByLabelText('Desde (meses)'), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText('Menos de (años)'), { target: { value: '6' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' })));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/no se contaría a nadie/i)).not.toBeInTheDocument();
  });
});

describe('IndicadorForm encounter types contract', () => {
  it('serializes encounter types, min occurrences and the day window into the definicion', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <IndicadorForm
        mode="create"
        defaultValues={{
          nombre: 'CRED Neonato',
          tipo: 'conteo_pacientes',
          selectedEncounterTypes: [{ uuid: 'enc-cred', display: 'CRED Neonato' }],
        }}
        onSubmit={onSubmit}
      />,
    );

    fireEvent.change(screen.getByLabelText('Mínimo de ocurrencias'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Hasta (días)'), { target: { value: '28' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' })));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].definicion).toEqual({
      tipo: 'conteo_pacientes',
      evento: {
        minimo_ocurrencias: 4,
        encounter_type_uuids: ['enc-cred'],
      },
      poblacion: {
        min_anios: undefined,
        min_meses: undefined,
        min_dias: undefined,
        max_anios_excl: undefined,
        max_meses_excl: undefined,
        max_dias: 28,
        sexo: undefined,
      },
    });
  });

  it('does not render an encounter-type picker', () => {
    render(<IndicadorForm mode="create" defaultValues={{ nombre: 'Window' }} onSubmit={vi.fn()} />);

    expect(screen.queryByRole('searchbox', { name: 'Tipos de atención' })).not.toBeInTheDocument();
  });
});

describe('IndicadorForm diagnosis type control', () => {
  it('offers the diagnosis type as radio options and submits the selected one', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <IndicadorForm
        mode="create"
        defaultValues={{
          nombre: 'Con diagnósticos',
          filtroClinico: 'diagnosticos',
          selectedDiagnosticos: [{ uuid: 'dx-1', nombre: 'Anemia' }],
        }}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByRole('radio', { name: 'Definitivo' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Presuntivo' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Sin especificar' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Presuntivo' }));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' })));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].definicion.evento.diagnosticos).toEqual([
      { concepto_uuids: ['dx-1'], tipo_diagnostico: 'presuntivo' },
    ]);
  });
});
