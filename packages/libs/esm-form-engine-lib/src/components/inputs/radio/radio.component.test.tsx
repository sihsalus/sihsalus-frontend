import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { useFormProviderContext } from '../../../provider/form-provider';
import type { FormField } from '../../../types';
import Radio from './radio.component';

vi.mock('../../../provider/form-provider', () => ({ useFormProviderContext: vi.fn() }));

const field: FormField = {
  id: 'choice',
  type: 'obs',
  label: 'Choice',
  questionOptions: {
    rendering: 'radio',
    concept: 'synthetic-question',
    answers: [
      { concept: 'synthetic-a', label: 'First' },
      { concept: 'synthetic-b', label: 'Second' },
    ],
  },
};

beforeEach(() => {
  vi.mocked(useFormProviderContext).mockReturnValue({ sessionMode: 'edit', layoutType: 'desktop' } as never);
});

function setup(initialValue: string | null) {
  const onChange = vi.fn();
  function ControlledRadio() {
    const [value, setValue] = useState<string | number | null | undefined>(initialValue);
    return (
      <Radio
        field={field}
        value={value}
        errors={[]}
        warnings={[]}
        setFieldValue={(nextValue) => {
          onChange(nextValue);
          setValue(nextValue);
        }}
      />
    );
  }

  render(<ControlledRadio />);
  const first = screen.getByRole('radio', { name: 'First' });
  const second = screen.getByRole('radio', { name: 'Second' });
  return { user: userEvent.setup(), first, second, onChange };
}

it('replaces a loaded observation in one change and checks the answer sent to the form', async () => {
  const { user, first, second, onChange } = setup('synthetic-a');
  expect(first).toBeChecked();
  expect(onChange).not.toHaveBeenCalled();

  await user.click(screen.getByText('Second'));

  expect(first).not.toBeChecked();
  expect(second).toBeChecked();
  expect(onChange.mock.calls).toEqual([['synthetic-b']]);
});

it('selects once, clears only the selected answer and allows selecting it again', async () => {
  const { user, first, second, onChange } = setup(null);

  await user.click(first);
  expect(first).toBeChecked();
  await user.click(first);
  expect(first).not.toBeChecked();
  expect(second).not.toBeChecked();
  await user.click(first);
  expect(first).toBeChecked();
  expect(onChange.mock.calls).toEqual([['synthetic-a'], [null], ['synthetic-a']]);
});

it('changes the selected observation with the arrow keys without sending a transient clear', async () => {
  const { user, first, second, onChange } = setup('synthetic-a');
  await user.tab();
  expect(first).toHaveFocus();

  await user.keyboard('{ArrowDown}');

  expect(second).toHaveFocus();
  expect(second).toBeChecked();
  expect(first).not.toBeChecked();
  expect(onChange.mock.calls).toEqual([['synthetic-b']]);
});

it('reflects a loaded value and an external reset without emitting a change', () => {
  const setFieldValue = vi.fn();
  const props = { field, errors: [], warnings: [], setFieldValue };
  const { rerender } = render(<Radio {...props} value={undefined} />);
  rerender(<Radio {...props} value="synthetic-b" />);
  expect(screen.getByRole('radio', { name: 'Second' })).toBeChecked();

  rerender(<Radio {...props} value={null} />);

  expect(screen.queryByRole('radio', { checked: true })).not.toBeInTheDocument();
  expect(setFieldValue).not.toHaveBeenCalled();
});

it('keeps focus when earlier choices are hidden and prevents clearing a disabled answer', async () => {
  const user = userEvent.setup();
  const setFieldValue = vi.fn();
  const props = { value: 'synthetic-b', errors: [], warnings: [], setFieldValue };
  const { rerender } = render(<Radio {...props} field={field} />);
  await user.tab();
  expect(screen.getByRole('radio', { name: 'Second' })).toHaveFocus();
  const answers = field.questionOptions.answers.map((answer) => ({
    ...answer,
    isHidden: answer.concept === 'synthetic-a',
  }));
  rerender(<Radio {...props} field={{ ...field, questionOptions: { ...field.questionOptions, answers } }} />);
  expect(screen.queryByRole('radio', { name: 'First' })).not.toBeInTheDocument();
  const second = screen.getByRole('radio', { name: 'Second' });
  expect(second).toHaveFocus();
  expect(second).toBeChecked();

  rerender(<Radio {...props} field={{ ...field, isDisabled: true }} />);
  await user.click(screen.getByText('Second'));
  expect(second).toBeDisabled();
  expect(second).toBeChecked();
  expect(setFieldValue).not.toHaveBeenCalled();
});
