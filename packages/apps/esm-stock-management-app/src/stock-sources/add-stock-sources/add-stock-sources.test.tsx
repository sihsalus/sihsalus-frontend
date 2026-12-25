import {
  type FetchResponse,
  getDefaultsFromConfigSchema,
  openmrsFetch,
  showSnackbar,
  useConfig,
} from '@openmrs/esm-framework';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps } from 'react';
import { renderWithSwr } from 'test-utils';
import { type ConfigObject, configSchema } from '../../config-schema';
import { type StockSource } from '../../core/api/types/stockOperation/StockSource';
import StockSourceForm from './add-stock-sources.workspace';

const mockOpenmrsFetch = vi.mocked(openmrsFetch);

const diris = {
  uuid: 'diris',
  acronym: 'DL',
  name: 'DIRIS Loreto',
  sourceType: { uuid: 'purchase', display: 'Compra' },
} as StockSource;

type FormProps = ComponentProps<typeof StockSourceForm>;

const renderForm = (extraProps: Partial<FormProps> = {}) => {
  const props: FormProps = {
    closeWorkspace: vi.fn(),
    closeWorkspaceWithSavedChanges: vi.fn(),
    promptBeforeClosing: vi.fn(),
    setTitle: vi.fn(),
    ...extraProps,
  };
  return { ...renderWithSwr(<StockSourceForm {...props} />), props };
};

const getSent = () =>
  mockOpenmrsFetch.mock.calls
    .filter(([, init]) => init?.method === 'POST')
    .map(([url, init]) => ({ body: init.body, path: String(url).split('/stockmanagement/')[1] }));

describe('StockSourceForm', () => {
  beforeEach(() => {
    vi.mocked(useConfig<ConfigObject>).mockReturnValue(getDefaultsFromConfigSchema(configSchema));
    mockOpenmrsFetch.mockImplementation(
      async (url: string) =>
        ({
          data: url.includes('/concept/')
            ? {
                uuid: 'source-types',
                setMembers: [
                  { uuid: 'purchase', display: 'Compra' },
                  { uuid: 'donation', display: 'Donación' },
                ],
              }
            : { uuid: 'saved' },
        }) as FetchResponse,
    );
  });

  it('registers a source without an acronym, which the server needs as an empty text', async () => {
    const user = userEvent.setup();
    const { props } = renderForm();

    await user.type(screen.getByRole('textbox', { name: 'Full name' }), ' Vicariato Apostólico ');
    await screen.findByRole('option', { name: 'Donación' });
    await user.selectOptions(screen.getByRole('combobox', { name: 'Source type' }), 'Donación');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
    expect(getSent()).toEqual([
      { body: { acronym: '', name: 'Vicariato Apostólico', sourceType: 'donation' }, path: 'stocksource' },
    ]);
    expect(showSnackbar).toHaveBeenCalledWith({
      kind: 'success',
      subtitle: 'Vicariato Apostólico',
      title: 'Source saved',
    });
  });

  it('changes a source in its place', async () => {
    const user = userEvent.setup();
    const { props } = renderForm({ model: diris });

    const name = screen.getByRole('textbox', { name: 'Full name' });
    expect(name).toHaveValue('DIRIS Loreto');
    expect(screen.getByRole('textbox', { name: 'Acronym or code (optional)' })).toHaveValue('DL');
    // It is in sight even before the list of types arrives.
    expect(screen.getByRole('combobox', { name: 'Source type' })).toHaveValue('purchase');

    await user.clear(name);
    await user.type(name, 'DIRESA Loreto');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(props.closeWorkspaceWithSavedChanges).toHaveBeenCalled());
    expect(getSent()).toEqual([
      { body: { acronym: 'DL', name: 'DIRESA Loreto', sourceType: 'purchase' }, path: 'stocksource/diris' },
    ]);
  });

  it('asks for what is missing next to its field', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByRole('textbox', { name: 'Full name' }), '   ');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Full name' })).toBeInvalid());
    expect(screen.getByRole('combobox', { name: 'Source type' })).toBeInvalid();
    expect(getSent()).toEqual([]);
  });

  it('keeps what was typed when the server refuses it', async () => {
    const user = userEvent.setup();
    const { props } = renderForm({ model: diris });
    mockOpenmrsFetch.mockRejectedValue(new Error('Synthetic failure'));

    await user.type(screen.getByRole('textbox', { name: 'Full name' }), ' y Alto Amazonas');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('The source could not be saved')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Full name' })).toHaveValue('DIRIS Loreto y Alto Amazonas');
    expect(props.closeWorkspaceWithSavedChanges).not.toHaveBeenCalled();
    expect(showSnackbar).not.toHaveBeenCalled();
  });

  it('warns before losing what was typed, and starts again when another source is opened', async () => {
    const user = userEvent.setup();
    const { props, rerender } = renderForm({ formKey: 1 });
    const hasChanges = () => vi.mocked(props.promptBeforeClosing).mock.lastCall[0]();

    expect(hasChanges()).toBe(false);
    await user.type(screen.getByRole('textbox', { name: 'Full name' }), 'CENARES');
    expect(hasChanges()).toBe(true);

    rerender(<StockSourceForm {...props} formKey={2} model={diris} />);
    expect(screen.getByRole('textbox', { name: 'Full name' })).toHaveValue('DIRIS Loreto');
    expect(hasChanges()).toBe(false);
  });
});
