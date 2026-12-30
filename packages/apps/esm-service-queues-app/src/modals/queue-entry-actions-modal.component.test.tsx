import { getDefaultsFromConfigSchema, type OpenmrsDatePickerProps, useConfig } from '@openmrs/esm-framework';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockQueueEntryBrian, mockQueues, renderWithSwr } from 'test-utils';
import { type ConfigObject, configSchema } from '../config-schema';
import QueueEntryActionModal from './queue-entry-actions-modal.component';

vi.mock('../hooks/useQueues', () => ({
  useQueues: () => ({ queues: mockQueues, isLoading: false, error: undefined }),
}));

// The real picker reports null when it is emptied; the shared mock reports an Invalid Date.
vi.mock('@openmrs/esm-framework', async (importOriginal) => {
  const framework = await importOriginal<typeof import('@openmrs/esm-framework')>();
  return {
    ...framework,
    OpenmrsDatePicker: ({ onChange, ...props }: OpenmrsDatePickerProps) => (
      <framework.OpenmrsDatePicker
        {...props}
        onChange={(date) => onChange?.(date && !Number.isNaN(date.getTime()) ? date : null)}
      />
    ),
  };
});

beforeEach(() => {
  vi.mocked(useConfig<ConfigObject>).mockReturnValue(getDefaultsFromConfigSchema<ConfigObject>(configSchema));
});

it('does not save an emptied start date and saves the day chosen afterwards', async () => {
  const user = userEvent.setup();
  const submitAction = vi.fn().mockResolvedValue({ status: 200 });
  renderWithSwr(
    <QueueEntryActionModal
      queueEntry={mockQueueEntryBrian}
      closeModal={vi.fn()}
      modalParams={{
        modalTitle: 'Edit entry',
        submitButtonText: 'Save entry',
        submitSuccessTitle: 'Saved',
        submitSuccessText: 'Entry saved',
        submitFailureTitle: 'Not saved',
        submitAction,
        disableSubmit: () => false,
        isEdit: true,
        showQueuePicker: false,
        showStatusPicker: false,
      }}
    />,
  );
  await user.click(screen.getByRole('checkbox', { name: 'Now' }));

  const date = screen.getByLabelText('Date');
  const submit = screen.getByRole('button', { name: 'Save entry' });
  expect(submit).toBeEnabled();

  fireEvent.change(date, { target: { value: '' } });
  expect(date).toHaveValue('');
  expect(screen.getByText('Required')).toBeInTheDocument();
  expect(submit).toBeDisabled();

  fireEvent.change(date, { target: { value: '2024-01-05' } });
  expect(date).toHaveValue('05/01/2024');
  expect(screen.queryByText('Required')).not.toBeInTheDocument();
  await user.click(submit);
  expect(submitAction).toHaveBeenCalledExactlyOnceWith(
    mockQueueEntryBrian,
    expect.objectContaining({ transitionDate: new Date(2024, 0, 5) }),
  );
});
