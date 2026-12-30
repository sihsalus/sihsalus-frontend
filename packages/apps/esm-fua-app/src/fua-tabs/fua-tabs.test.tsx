import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import useFuaRequests, { useFuaEstados } from '../hooks/useFuaRequests';

import FuaTabs from './fua-tabs.component';

vi.mock('../fua/visitTable', () => ({ default: () => null }));
vi.mock('../fua/fuaFormatTable', () => ({ default: () => null }));
vi.mock('../hooks/useFuaRequests', () => ({ default: vi.fn(), useFuaEstados: vi.fn(), setFuaEstado: vi.fn() }));

beforeEach(() => {
  vi.mocked(useFuaRequests).mockReturnValue({
    fuaOrders: [],
    hasLoadedRequests: true,
    isLoading: false,
    isError: undefined,
    mutate: vi.fn(),
    isValidating: false,
  });
  vi.mocked(useFuaEstados).mockReturnValue({
    estados: [{ uuid: 'completed', id: 3, nombre: 'Completado' }],
  } as ReturnType<typeof useFuaEstados>);
});

it('lists what was sent to SETI-SIS in its own tab', async () => {
  render(<FuaTabs />);
  const requested = vi.mocked(useFuaRequests).mock.calls.map(([params]) => params?.status);
  expect([...new Set(requested)]).toEqual([null, 'ENVIADO']);

  await userEvent.click(screen.getByRole('tab', { name: 'Envio FUAs' }));
  expect(screen.getByRole('searchbox', { name: 'Buscar Nombre o DNI' })).toBeInTheDocument();
  expect(screen.queryByRole('combobox', { name: 'Estado' })).not.toBeInTheDocument();
});

it('names the filters of the requested ones', async () => {
  render(<FuaTabs />);
  await userEvent.click(screen.getByRole('tab', { name: 'FUAs solicitados' }));
  expect(screen.getByRole('searchbox', { name: 'Buscar Nombre o DNI' })).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Fecha' })).toHaveValue('none');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Estado' }), 'Completado');
  expect(screen.getByRole('combobox', { name: 'Estado' })).toHaveValue('completed');
});
