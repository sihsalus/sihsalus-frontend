import { showSnackbar } from '@openmrs/esm-framework';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

import type { Mock } from 'vitest';
import { setFuaEstado, useFuaEstados } from '../hooks/useFuaRequests';

import ChangeFuaStatusModal from './change-fua-status.modal';

vi.mock('../hooks/useFuaRequests', () => ({
  setFuaEstado: vi.fn(),
  useFuaEstados: vi.fn(),
}));
vi.mock('@openmrs/esm-framework', async () => ({
  ...(await vi.importActual('@openmrs/esm-framework')),
  showSnackbar: vi.fn(),
}));
vi.mock('@sihsalus/esm-rbac', async () => {
  const React = await import('react');

  return {
    RequirePrivilege: ({ children }: { children?: ReactNode }) => React.createElement(React.Fragment, null, children),
  };
});

const mockFuaPendiente = {
  uuid: 'fua-1',
  id: 1,
  visitUuid: 'visit-1',
  name: 'FUA Test',
  payload: '{}',
  fuaEstado: { uuid: 'e-1', id: 1, nombre: 'Pendiente' },
  fechaCreacion: Date.now(),
  fechaActualizacion: Date.now(),
};

const mockFuaEnviado = {
  ...mockFuaPendiente,
  fuaEstado: { uuid: 'e-4', id: 4, nombre: 'Enviado a SETI-SIS' },
};

const mockFuaRechazado = {
  ...mockFuaPendiente,
  fuaEstado: { uuid: 'e-5', id: 5, nombre: 'Rechazado' },
};

const mockFuaCancelado = {
  ...mockFuaPendiente,
  fuaEstado: { uuid: 'e-6', id: 6, nombre: 'Cancelado' },
};

function mockCatalogue(names: string[]) {
  vi.mocked(useFuaEstados).mockReturnValue({
    estados: names.map((nombre, index) => ({ id: index + 1, nombre, uuid: 'e-' + (index + 1), activo: true })),
    isError: null,
    isLoading: false,
    isValidating: false,
    mutate: vi.fn(),
  });
}
describe('ChangeFuaStatusModal — transitions', () => {
  const closeModal = vi.fn();
  const onStatusChanged = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockCatalogue(['Pendiente', 'En Proceso', 'Completado', 'Enviado a SETI-SIS', 'Rechazado', 'Cancelado']);
  });

  it('does not confuse the issued state with a rejection even when their IDs coincide', () => {
    mockCatalogue(['PENDIENTE', 'VALIDACION', 'APROBADO', 'RECHAZADO', 'EMITIDO', 'CANCELADO', 'REEMBOLSADO']);
    const issued = { ...mockFuaPendiente, fuaEstado: { uuid: 'e-5', id: 5, nombre: 'EMITIDO' } };
    render(<ChangeFuaStatusModal closeModal={closeModal} fuaRequest={issued} />);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
  });

  it('only offers actions that match the installed labels and uses their actual IDs', async () => {
    mockCatalogue(['PENDIENTE', 'VALIDACION', 'APROBADO', 'CANCELADO']);
    render(<ChangeFuaStatusModal closeModal={closeModal} fuaRequest={mockFuaPendiente} />);
    expect(screen.queryByRole('option', { name: 'En Proceso' })).toBeNull();
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '4' } });
    fireEvent.click(screen.getByText('Guardar'));
    await waitFor(() => expect(setFuaEstado).toHaveBeenCalledWith(1, 4, expect.any(AbortController)));
  });

  it('drops a selection after a catalogue change', () => {
    const ui = () => <ChangeFuaStatusModal closeModal={closeModal} fuaRequest={mockFuaPendiente} />;
    const { rerender } = render(ui());
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '2' } });
    mockCatalogue(['PENDIENTE', 'VALIDACION', 'CANCELADO']);
    rerender(ui());
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
  });

  it('shows EN_PROCESO and CANCELADO as options from PENDIENTE', () => {
    render(
      <ChangeFuaStatusModal closeModal={closeModal} fuaRequest={mockFuaPendiente} onStatusChanged={onStatusChanged} />,
    );
    const options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options).toContain('En Proceso');
    expect(options).toContain('Cancelado');
    expect(options).not.toContain('Completado');
    expect(options).not.toContain('Enviado a SETI-SIS');
  });

  it('shows RECHAZADO as option from ENVIADO (SETI-SIS rejection)', () => {
    render(
      <ChangeFuaStatusModal closeModal={closeModal} fuaRequest={mockFuaEnviado} onStatusChanged={onStatusChanged} />,
    );
    const options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options).toContain('Rechazado');
  });

  it('shows PENDIENTE as option from RECHAZADO (correction flow)', () => {
    render(
      <ChangeFuaStatusModal closeModal={closeModal} fuaRequest={mockFuaRechazado} onStatusChanged={onStatusChanged} />,
    );
    const options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options).toContain('Pendiente');
  });

  it('shows no transitions for CANCELADO (final state)', () => {
    render(
      <ChangeFuaStatusModal closeModal={closeModal} fuaRequest={mockFuaCancelado} onStatusChanged={onStatusChanged} />,
    );
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('calls setFuaEstado with selected estado and calls onStatusChanged', async () => {
    (setFuaEstado as Mock).mockResolvedValueOnce({ data: {} });

    render(
      <ChangeFuaStatusModal closeModal={closeModal} fuaRequest={mockFuaPendiente} onStatusChanged={onStatusChanged} />,
    );

    fireEvent.change(screen.getByRole('combobox'), { target: { value: '2' } }); // En Proceso
    fireEvent.click(screen.getByText('Guardar'));

    await waitFor(() => expect(setFuaEstado).toHaveBeenCalledWith(1, 2, expect.any(AbortController)));
    await waitFor(() => expect(onStatusChanged).toHaveBeenCalled());
    await waitFor(() => expect(closeModal).toHaveBeenCalled());
  });

  it('shows error snackbar when setFuaEstado fails', async () => {
    (setFuaEstado as Mock).mockRejectedValueOnce(new Error('Network error'));

    render(
      <ChangeFuaStatusModal closeModal={closeModal} fuaRequest={mockFuaPendiente} onStatusChanged={onStatusChanged} />,
    );

    fireEvent.change(screen.getByRole('combobox'), { target: { value: '2' } });
    fireEvent.click(screen.getByText('Guardar'));

    await waitFor(() => expect(showSnackbar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'error' })));
    await waitFor(() => expect(closeModal).not.toHaveBeenCalled());
  });
});
