import {
  age,
  type FetchResponse,
  getDefaultsFromConfigSchema,
  openmrsFetch,
  type Session,
  useConfig,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useReactToPrint } from 'react-to-print';
import { renderWithSwr } from 'test-utils';
import { type Config, configSchema } from '../../config-schema';
import { fetchLabOrderResults } from '../../laboratory-results.resource';
import { resultObservation, resultOrder } from '../../laboratory-results.test-fixtures';
import PrintLabResultsModal from './print-lab-results-modal.component';

vi.mock('../../laboratory-results.resource', async (original) => ({
  ...(await original()),
  fetchLabOrderResults: vi.fn(),
}));
vi.mock('react-to-print', () => ({ useReactToPrint: vi.fn() }));
const fetchResults = vi.mocked(fetchLabOrderResults);
const print = vi.fn();
const closeModal = vi.fn();
const professional = {
  uuid: 'synthetic-professional',
  person: { uuid: 'synthetic-technologist', display: 'Profesional de prueba' },
  attributes: [{ value: 'CTMP 12345', attributeType: { uuid: '0da4d3db-4385-40de-a4b0-fd8d89c4ec10' } }],
};
const detail = (term: string) => screen.getByText(term).nextElementSibling;

beforeEach(() => {
  vi.mocked(userHasAccess).mockReturnValue(true);
  vi.mocked(useConfig<Config>).mockReturnValue(getDefaultsFromConfigSchema(configSchema));
  vi.mocked(useSession).mockReturnValue({
    authenticated: true,
    sessionId: 'synthetic-session',
    currentProvider: { uuid: professional.uuid, identifier: 'synthetic' },
    sessionLocation: { uuid: 'synthetic-hospital', display: 'Hospital de prueba', links: [] },
  } as Session);
  vi.mocked(openmrsFetch)
    .mockReset()
    .mockResolvedValue({ data: professional } as FetchResponse);
  vi.mocked(useReactToPrint).mockReturnValue(print);
  fetchResults.mockReset().mockResolvedValue([{ order: resultOrder, observation: resultObservation }]);
});

it('prints the selected patient and persisted zero, range and comment from its dedicated preview', async () => {
  renderWithSwr(<PrintLabResultsModal orders={[resultOrder]} closeModal={closeModal} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Print' })).toBeEnabled());
  expect(detail('Patient')).toHaveTextContent('Paciente de prueba');
  const table = screen.getByRole('table');
  expect(within(table).getByRole('cell', { name: '0' })).toBeInTheDocument();
  expect(within(table).getByRole('cell', { name: '0 – 20' })).toBeInTheDocument();
  expect(within(table).getByRole('rowheader', { name: /SYN-LAB-001.*Comentario sintético/ })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Print' }));
  expect(print).toHaveBeenCalledOnce();
  expect(vi.mocked(useReactToPrint).mock.lastCall[0].contentRef.current).toContainElement(table);
  expect(fetchResults).toHaveBeenCalledWith([resultOrder]);
});

it('prints the data that the health record standard asks for', async () => {
  fetchResults.mockResolvedValue([
    { order: resultOrder, observation: resultObservation, readOn: 'Wed, 23 Sep 2026 15:30:00 GMT' },
  ]);
  renderWithSwr(<PrintLabResultsModal orders={[resultOrder]} closeModal={closeModal} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Print' })).toBeEnabled());

  expect(screen.getByText('Hospital de prueba')).toBeInTheDocument();
  expect(detail('Medical record no.')).toHaveTextContent('HC-0001');
  expect(detail('DNI')).toHaveTextContent('00000001');
  expect(detail('Age')).toHaveTextContent(age(resultOrder.patient.person.birthdate));
  expect(detail('Sex')).toHaveTextContent('Female');
  expect(detail('Issued on')).toHaveTextContent(/2026/);
  expect(detail('Requested by')).toHaveTextContent('Solicitante de prueba');
  expect(detail('Service')).toHaveTextContent('Servicio de prueba');
  expect(detail('Requested on')).toHaveTextContent(/2026/);
  expect(screen.getByText('Profesional de prueba')).toBeInTheDocument();
  expect(screen.getByText('Registration no. CTMP 12345')).toBeInTheDocument();
  expect(screen.getByText('Signature and seal')).toBeInTheDocument();
});

it.each([
  ['has no registration number', () => Promise.resolve({ data: { ...professional, attributes: [] } } as FetchResponse)],
  ['cannot be read', () => Promise.reject(new Error('private detail'))],
])('leaves the signature to be filled in by hand when the professional %s', async (_, answer) => {
  vi.mocked(openmrsFetch).mockImplementation(answer);
  renderWithSwr(<PrintLabResultsModal orders={[resultOrder]} closeModal={closeModal} />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Print' })).toBeEnabled());

  expect(screen.getByText('Name, signature, seal and registration no.')).toBeInTheDocument();
  expect(screen.queryByText('Profesional de prueba')).not.toBeInTheDocument();
  expect(detail('Issued on')).toHaveTextContent('—');
});

it.each([
  ['<', 21, ''],
  ['>', -1, ''],
  ['<=', 21, ''],
  ['>=', -1, ''],
  ['<', 0, 'Low'],
  ['>', 20, 'High'],
  ['<=', 0, ''],
  ['>=', 20, ''],
  ['≤', -1, 'Low'],
  ['≥', 21, 'High'],
  ['=', 21, 'High'],
  ['~', 21, ''],
] as const)(
  'prints %s%s with a flag only if the whole interval is outside the saved range',
  async (valueModifier, value, flag) => {
    fetchResults.mockResolvedValue([
      { order: resultOrder, observation: { ...resultObservation, valueModifier, value } },
    ]);
    renderWithSwr(<PrintLabResultsModal orders={[resultOrder]} closeModal={closeModal} />);

    const table = await screen.findByRole('table');
    const expected = [`${valueModifier}${value}`, flag].filter(Boolean).join(' ');
    expect(within(table).getByRole('cell', { name: expected })).toBeInTheDocument();
  },
);

it('puts the results of one request in one table and says which ones are out of range', async () => {
  const observation = (uuid: string, value: number) => ({
    ...resultObservation,
    uuid,
    value,
    concept: { ...resultObservation.concept, display: uuid },
  });
  const orders = ['high', 'low', 'later'].map((uuid) => ({ ...resultOrder, uuid }));
  orders[2].encounter = { ...resultOrder.encounter, uuid: 'later-encounter' };
  fetchResults.mockResolvedValue([
    { order: orders[0], observation: observation('Glucosa', 21) },
    { order: orders[1], observation: observation('Potasio', -1) },
    { order: orders[2], observation: observation('Sodio', 20) },
  ]);
  renderWithSwr(<PrintLabResultsModal orders={orders} closeModal={closeModal} />);

  const [first, second, ...others] = await screen.findAllByRole('table');
  expect(others).toEqual([]);
  expect(within(first).getByRole('cell', { name: '21 High' })).toBeInTheDocument();
  expect(within(first).getByRole('cell', { name: '-1 Low' })).toBeInTheDocument();
  expect(within(second).getByRole('cell', { name: '20' })).toBeInTheDocument();
});

it('prints nested coded/text results and excludes voided members without inventing a reference range', async () => {
  fetchResults.mockResolvedValue([
    {
      order: resultOrder,
      observation: {
        ...resultObservation,
        value: null,
        groupMembers: [
          {
            ...resultObservation,
            uuid: 'coded',
            value: { uuid: 'negative', display: 'Negativo' },
            referenceRange: null,
          },
          {
            ...resultObservation,
            uuid: 'group',
            value: null,
            groupMembers: [{ ...resultObservation, uuid: 'text', value: 'Resultado de texto' }],
          },
          { ...resultObservation, uuid: 'voided', value: 'Resultado anulado', voided: true },
        ],
      },
    },
  ]);
  renderWithSwr(<PrintLabResultsModal orders={[resultOrder]} closeModal={closeModal} />);
  const cell = await screen.findByRole('cell', { name: 'Negativo' });
  expect(within(cell.closest('tr')).getByRole('cell', { name: '—' })).toBeInTheDocument();
  expect(screen.getByText('Resultado de texto')).toBeInTheDocument();
  expect(screen.queryByText('Resultado anulado')).not.toBeInTheDocument();
});

it('disables printing while loading and on failure, hides raw errors, then permits an explicit retry', async () => {
  let reject: (error: Error) => void;
  fetchResults.mockImplementationOnce(
    () =>
      new Promise((_, fail) => {
        reject = fail;
      }),
  );
  renderWithSwr(<PrintLabResultsModal orders={[resultOrder]} closeModal={closeModal} />);
  expect(screen.getByRole('button', { name: 'Print' })).toBeDisabled();
  await waitFor(() => expect(fetchResults).toHaveBeenCalledOnce());
  reject(new Error('secret patient HTTP 403'));
  expect(
    await screen.findByText('Could not load all selected results. No report is available to print.'),
  ).toBeInTheDocument();
  expect(screen.queryByText(/secret patient/)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Print' })).toBeDisabled();
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Print' })).toBeEnabled());
});

it.each(['permission', 'mixed patients', 'empty', 'pending'])('does not read or print with %s', (condition) => {
  if (condition === 'permission') vi.mocked(userHasAccess).mockReturnValue(false);
  const orders =
    condition === 'empty'
      ? []
      : condition === 'mixed patients'
        ? [resultOrder, { ...resultOrder, uuid: 'other', patient: { ...resultOrder.patient, uuid: 'other' } }]
        : condition === 'pending'
          ? [{ ...resultOrder, fulfillerStatus: 'ON_HOLD' as const }]
          : [resultOrder];
  renderWithSwr(<PrintLabResultsModal orders={orders} closeModal={closeModal} />);
  expect(screen.getByRole('button', { name: 'Print' })).toBeDisabled();
  expect(fetchResults).not.toHaveBeenCalled();
  expect(print).not.toHaveBeenCalled();
});
