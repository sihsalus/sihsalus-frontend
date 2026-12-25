import {
  closeWorkspace,
  type FetchResponse,
  getDefaultsFromConfigSchema,
  launchWorkspace,
  openmrsFetch,
  UserHasAccess,
  useConfig,
} from '@openmrs/esm-framework';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithSwr } from 'test-utils';
import { type ConfigObject, configSchema } from '../config-schema';
import { type StockSource } from '../core/api/types/stockOperation/StockSource';
import StockSources from './stock-sources.component';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);
const mockUserHasAccess = vi.mocked(UserHasAccess);

const donation = {
  uuid: 'donation',
  display: 'Tipo de fuente de inventario: Donación',
  names: [{ conceptNameType: 'SHORT', locale: 'en', name: 'Donación' }],
};
const purchase = { uuid: 'purchase', display: 'Compra' };

const makeSource = (name: string, sourceType = purchase) =>
  ({ uuid: name, acronym: name.slice(0, 3).toUpperCase(), name, sourceType }) as StockSource;

const sources = [
  ...Array.from({ length: 11 }, (_, index) => makeSource(`Proveedor ${index + 1}`)),
  makeSource('Vicariato Apostólico', donation),
];

describe('StockSources', () => {
  beforeEach(() => {
    mockUserHasAccess.mockReset();
    vi.mocked(useConfig<ConfigObject>).mockReturnValue(getDefaultsFromConfigSchema(configSchema));
    vi.mocked(closeWorkspace).mockImplementation((_name, options) => {
      options?.onWorkspaceClose?.();
      return true;
    });
    mockOpenmrsFetch.mockImplementation(
      async (url: string) =>
        ({
          data: url.includes('/concept/')
            ? { uuid: 'source-types', setMembers: [donation, purchase] }
            : { results: sources, totalCount: sources.length },
        }) as FetchResponse,
    );
  });

  it('looks for the typed words in every source and not only in the page in sight', async () => {
    const user = userEvent.setup();
    renderWithSwr(<StockSources />);
    await screen.findByText('Proveedor 1');
    expect(screen.queryByText('Vicariato Apostólico')).not.toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search sources' }), 'apostolico');

    expect(screen.getByText('Vicariato Apostólico')).toBeInTheDocument();
    expect(screen.queryByText('Proveedor 1')).not.toBeInTheDocument();
  });

  it('shows the sources of the chosen type', async () => {
    const user = userEvent.setup();
    renderWithSwr(<StockSources />);
    await screen.findByText('Proveedor 1');

    await user.selectOptions(await screen.findByRole('combobox', { name: 'Source type' }), 'Donación');

    const row = screen.getByText('Vicariato Apostólico').closest('tr');
    expect(row).toHaveTextContent('VIC');
    expect(row).toHaveTextContent('Donación');
    expect(row).not.toHaveTextContent('Tipo de fuente');
    expect(screen.queryByText('Proveedor 1')).not.toBeInTheDocument();
  });

  it('opens the form of a source from its name and names what each button deletes', async () => {
    const user = userEvent.setup();
    renderWithSwr(<StockSources />);

    await user.click(await screen.findByRole('button', { name: 'Proveedor 2' }));

    expect(launchWorkspace).toHaveBeenCalledWith('stock-sources-form-workspace', {
      formKey: expect.any(Number),
      model: sources[1],
      workspaceTitle: 'Edit stock source',
    });
    expect(screen.getByRole('button', { name: 'Delete Source: Proveedor 2' })).toBeInTheDocument();
  });

  it('only shows the list to whoever cannot change it', async () => {
    mockUserHasAccess.mockImplementation(({ fallback }) => <>{fallback}</>);
    renderWithSwr(<StockSources />);

    expect(await screen.findByText('Proveedor 1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Proveedor 1' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete source/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add new source' })).not.toBeInTheDocument();
  });

  it('tells an error from an empty list', async () => {
    mockOpenmrsFetch.mockRejectedValue(new Error('Synthetic failure'));
    renderWithSwr(<StockSources />);

    await waitFor(() => expect(screen.getByText('Error State')).toBeInTheDocument());
    expect(screen.queryByText('No stock sources to display')).not.toBeInTheDocument();
  });
});
