import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useWatch } from 'react-hook-form';
import { ensureEncounterRoleField } from '../../../processors/encounter/encounter-role-field';
import { useFormProviderContext } from '../../../provider/form-provider';
import { getRegisteredDataSource } from '../../../registry/registry';
import { type FormField, type FormSchema } from '../../../types';
import UiSelectExtended from './ui-select-extended.component';

vi.mock('react-hook-form', () => ({
  useWatch: vi.fn(),
}));

vi.mock('../../../hooks/useDataSourceDependentValue', () => ({
  default: vi.fn(() => undefined),
}));

vi.mock('../../../provider/form-provider', () => ({
  useFormProviderContext: vi.fn(),
}));

vi.mock('../../../registry/registry', () => ({
  getRegisteredDataSource: vi.fn(),
}));

const mockUseWatch = vi.mocked(useWatch);
const mockUseFormProviderContext = vi.mocked(useFormProviderContext);
const mockGetRegisteredDataSource = vi.mocked(getRegisteredDataSource);
const fetchSingleItem = vi.fn();

function renderRole(isSearchable = true, source = 'explicit') {
  const contentField = {
    id: 'role',
    label: 'Rol',
    type: 'encounterRole',
    meta: {},
    questionOptions: { rendering: 'encounter-role', isSearchable },
  } as FormField;
  const schema = {
    pages: [{ id: 'social', sections: [{ questions: source === 'generated' ? [] : [contentField] }] }],
  } as FormSchema;
  ensureEncounterRoleField(schema);
  const field = schema.pages[0].sections[0].questions[0];
  const setFieldValue = vi.fn();
  render(<UiSelectExtended errors={[]} warnings={[]} setFieldValue={setFieldValue} value={undefined} field={field} />);
  return setFieldValue;
}

describe('UiSelectExtended', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseWatch.mockReturnValue('current-location-uuid' as never);
    mockUseFormProviderContext.mockReturnValue({
      layoutType: 'desktop',
      methods: {
        control: {},
        getFieldState: () => ({ isDirty: false }),
      },
      sessionMode: 'enter',
      workspaceLayout: 'minimized',
    } as never);
    fetchSingleItem.mockResolvedValue({
      uuid: 'current-location-uuid',
      display: 'Consultorio actual',
    });
    mockGetRegisteredDataSource.mockResolvedValue({
      fetchData: vi.fn(),
      fetchSingleItem,
      toUuidAndDisplay: (item) => item,
    } as never);
  });

  it('resolves and displays a searchable default value while creating an encounter', async () => {
    render(
      <UiSelectExtended
        errors={[]}
        field={
          {
            id: 'encounterLocation',
            isHidden: false,
            label: 'Consultorio / Servicio',
            meta: {},
            questionOptions: {
              datasource: { name: 'location_datasource' },
              isSearchable: true,
              rendering: 'encounter-location',
            },
            type: 'encounterLocation',
          } as never
        }
        setFieldValue={vi.fn()}
        value="current-location-uuid"
        warnings={[]}
      />,
    );

    await waitFor(() => expect(fetchSingleItem).toHaveBeenCalledWith('current-location-uuid'));

    // The resolved item is applied in a promise callback, so the skeleton is
    // still mounted right after the fetch call. Query asynchronously to wait
    // for the ComboBox to replace it.
    expect(await screen.findByRole('combobox')).toHaveValue('Consultorio actual');
  });
  it.each([
    ['explicit', true],
    ['generated', false],
    ['explicit', false],
  ] as const)(
    'preserves a saved historical role in %s fields with isSearchable %s, without offering it as a new choice',
    async (source, isSearchable) => {
      mockUseWatch.mockReturnValue('historical' as never);
      mockUseFormProviderContext.mockReturnValue({ ...mockUseFormProviderContext(), sessionMode: 'edit' } as never);
      const fetchData = vi.fn().mockResolvedValue([{ uuid: 'nurse', display: 'Enfermería' }]);
      fetchSingleItem.mockResolvedValue({ uuid: 'historical', display: 'Rol anterior' });
      mockGetRegisteredDataSource.mockResolvedValue({
        fetchData,
        fetchSingleItem,
        toUuidAndDisplay: (item) => item,
      } as never);
      const setFieldValue = renderRole(isSearchable, source);
      const user = userEvent.setup();

      await waitFor(() => expect(screen.getByRole('combobox')).toHaveValue('Rol anterior'));
      expect(fetchSingleItem).toHaveBeenCalledWith('historical');
      expect(setFieldValue).not.toHaveBeenCalled();
      await user.click(screen.getByRole('button', { name: /open/i }));
      expect(screen.getByRole('option', { name: 'Enfermería' })).toBeVisible();
      expect(screen.queryByRole('option', { name: 'Rol anterior' })).not.toBeInTheDocument();
      await user.tab();
      expect(setFieldValue).not.toHaveBeenCalledWith(null);
    },
  );

  it('reads a saved role by UUID in view mode when the role catalog is offline', async () => {
    mockUseWatch.mockReturnValue('historical' as never);
    mockUseFormProviderContext.mockReturnValue({ ...mockUseFormProviderContext(), sessionMode: 'view' } as never);
    const fetchData = vi.fn().mockRejectedValue(new Error('fixture offline'));
    fetchSingleItem.mockResolvedValue({ uuid: 'historical', display: 'Rol anterior' });
    mockGetRegisteredDataSource.mockResolvedValue({
      fetchData,
      fetchSingleItem,
      toUuidAndDisplay: (item) => item,
    } as never);
    const setFieldValue = renderRole();
    expect(await screen.findByText('Rol anterior')).toBeVisible();
    expect(fetchSingleItem).toHaveBeenCalledWith('historical');
    expect(setFieldValue).not.toHaveBeenCalled();
  });

  it('retains an unresolved saved UUID on blur and retries the catalog on demand', async () => {
    mockUseWatch.mockReturnValue('historical' as never);
    const fetchData = vi
      .fn()
      .mockRejectedValueOnce(new Error('fixture offline'))
      .mockResolvedValue([{ uuid: 'historical', display: 'Rol anterior' }]);
    fetchSingleItem.mockRejectedValueOnce(new Error('fixture offline'));
    mockGetRegisteredDataSource.mockResolvedValue({
      fetchData,
      fetchSingleItem,
      toUuidAndDisplay: (item) => item,
    } as never);
    const setFieldValue = renderRole();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('combobox'));
    await user.click(screen.getByRole('button', { name: 'Retry loading roles' }));
    await waitFor(() => expect(screen.getByRole('combobox')).toHaveValue('Rol anterior'));
    expect(setFieldValue).not.toHaveBeenCalled();
  });

  it('retries a failed role catalog when typing and filters the recovered catalog', async () => {
    mockUseWatch.mockReturnValue(undefined as never);
    const fetchData = vi
      .fn()
      .mockRejectedValueOnce(new Error('fixture offline'))
      .mockResolvedValue([
        { uuid: 'nurse', display: 'Enfermería' },
        { uuid: 'doctor', display: 'Médico' },
      ]);
    mockGetRegisteredDataSource.mockResolvedValue({
      fetchData,
      fetchSingleItem,
      toUuidAndDisplay: (item) => item,
    } as never);
    const setFieldValue = renderRole();
    const user = userEvent.setup();
    const retry = await screen.findByRole('button', { name: 'Retry loading roles' });
    expect(retry).toBeVisible();
    await user.type(screen.getByRole('combobox'), 'enfermeria');
    await user.click(await screen.findByRole('option', { name: 'Enfermería' }));
    expect(setFieldValue).toHaveBeenCalledWith('nurse');
    expect(fetchData).toHaveBeenCalledTimes(2);
    expect(fetchData.mock.calls.every(([query]) => query === null)).toBe(true);
  });

  it.each([
    ['explicit', false],
    ['explicit', true],
    ['generated', false],
  ] as const)(
    'opens the %s role catalog and supports keyboard selection when isSearchable is %s',
    async (source, isSearchable) => {
      mockUseWatch.mockReturnValue(undefined as never);
      const roles = [
        { uuid: 'nurse', display: 'Enfermería Responsable' },
        { uuid: 'doctor', display: 'Médico Responsable' },
      ];
      const fetchData = vi.fn().mockResolvedValue(roles);
      mockGetRegisteredDataSource.mockResolvedValue({
        fetchData,
        fetchSingleItem,
        toUuidAndDisplay: (item) => item,
      } as never);
      const setFieldValue = renderRole(isSearchable, source);
      const user = userEvent.setup();
      await waitFor(() => expect(fetchData).toHaveBeenCalledWith(null, expect.any(Object)));
      await user.click(await screen.findByRole('button', { name: /open/i }));
      expect(screen.getByText('Enfermería Responsable')).toBeVisible();
      expect(screen.getByText('Médico Responsable')).toBeVisible();

      if (isSearchable) {
        await user.type(screen.getByRole('combobox'), 'enfermeria');
        expect(screen.queryByText('Médico Responsable')).not.toBeInTheDocument();
      }

      await user.click(screen.getByText('Enfermería Responsable'));
      expect(setFieldValue).toHaveBeenCalledWith('nurse');
      expect(fetchData).toHaveBeenCalledTimes(1);
    },
  );

  it('announces a missing generated role and clears the error after selection', async () => {
    mockUseWatch.mockReturnValue(undefined as never);
    const roles = [{ uuid: 'nurse', display: 'Enfermería Responsable' }];
    const fetchData = vi.fn().mockResolvedValue(roles);
    mockGetRegisteredDataSource.mockResolvedValue({
      fetchData,
      fetchSingleItem,
      toUuidAndDisplay: (item) => item,
    } as never);
    const schema = {
      pages: [{ id: 'social', sections: [{ questions: [] }] }],
    } as FormSchema;
    ensureEncounterRoleField(schema);
    const field = schema.pages[0].sections[0].questions[0];
    const setFieldValue = vi.fn();
    const props = { field, setFieldValue, value: undefined, warnings: [] };
    const { rerender } = render(
      <UiSelectExtended
        {...props}
        errors={[{ resultType: 'error', errCode: 'field.required', message: 'Field is mandatory' }]}
      />,
    );
    await waitFor(() => expect(fetchData).toHaveBeenCalled());
    const input = await screen.findByRole('combobox');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(/Field is mandatory/);

    await userEvent.click(screen.getByRole('button', { name: /open/i }));
    await userEvent.click(screen.getByText('Enfermería Responsable'));
    expect(setFieldValue).toHaveBeenCalledWith('nurse');

    mockUseWatch.mockReturnValue('nurse' as never);
    rerender(<UiSelectExtended {...props} errors={[]} />);
    expect(input).toHaveValue('Enfermería Responsable');
    expect(input).not.toHaveAttribute('aria-invalid', 'true');
    expect(input).not.toHaveAccessibleDescription(/Field is mandatory/);
  });
});
