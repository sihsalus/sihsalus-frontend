import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useController, useForm } from 'react-hook-form';
import { DoseInput } from './dose-input.component';

function TestDoseInput({ initialDose }: { initialDose?: number }) {
  const { control } = useForm<{ doseNumber?: number | null }>({ defaultValues: { doseNumber: initialDose } });
  const { field, fieldState } = useController({ name: 'doseNumber', control });
  return <DoseInput field={field} fieldState={fieldState} vaccine="bcg-vaccine-uuid" sequences={[]} />;
}

describe('DoseInput', () => {
  it.each([undefined, 1, 2])('allows clearing and replacing dose %s without retaining digits', async (initialDose) => {
    const user = userEvent.setup();
    render(<TestDoseInput initialDose={initialDose} />);
    const input = screen.getByRole('spinbutton', { name: /dose number within series/i });

    await user.clear(input);
    expect(input).toHaveValue(null);
    await user.type(input, '3');
    expect(input).toHaveValue(3);
    await user.clear(input);
    expect(input).toHaveValue(null);
  });

  it('prevents scientific notation, signs, decimals, and symbols for manual dose numbers', () => {
    render(<TestDoseInput />);

    const input = screen.getByRole('spinbutton', { name: /dose number within series/i });
    for (const key of ['e', 'E', '+', '-', '.', ',']) {
      expect(fireEvent.keyDown(input, { key })).toBe(false);
    }
    expect(
      fireEvent.paste(input, {
        clipboardData: { getData: () => '1e2' },
      }),
    ).toBe(false);
  });
});

it('records a dose outside the schedule and shows the catch-up guidance of the vaccine', async () => {
  const user = userEvent.setup();
  function ScheduledDoseInput() {
    const { control, watch } = useForm<{ doseNumber?: number | null }>({ defaultValues: { doseNumber: 1 } });
    const { field, fieldState } = useController({ name: 'doseNumber', control });
    return (
      <>
        <DoseInput
          vaccine="synthetic-vaccine"
          sequences={[
            {
              vaccineConceptUuid: 'synthetic-vaccine',
              catchUpNote: 'Synthetic guidance',
              sequences: [{ sequenceNumber: 1, sequenceLabel: 'Dose-1' }],
            },
          ]}
          field={field}
          fieldState={fieldState}
        />
        <output>{String(watch('doseNumber'))}</output>
      </>
    );
  }
  render(<ScheduledDoseInput />);

  expect(screen.getByText('Synthetic guidance')).toBeInTheDocument();
  expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();

  await user.click(screen.getByRole('combobox', { name: /Sequence/i }));
  await user.click(screen.getByText('Another dose'));
  expect(screen.getByRole('status')).toHaveTextContent('null');

  await user.type(screen.getByRole('spinbutton', { name: /dose number within series/i }), '4');
  expect(screen.getByRole('status')).toHaveTextContent('4');
  expect(screen.getByRole('combobox', { name: /Sequence/i })).toHaveTextContent('Another dose');
});

it('shows an out-of-schedule historical ordinal without relabeling or changing it', () => {
  const onChange = vi.fn();
  render(
    <DoseInput
      vaccine="synthetic-vaccine"
      sequences={[
        { vaccineConceptUuid: 'synthetic-vaccine', sequences: [{ sequenceNumber: 1, sequenceLabel: 'Dose-1' }] },
      ]}
      field={{ value: 11, onChange }}
      fieldState={{ invalid: false, isTouched: false, isDirty: false, isValidating: false }}
    />,
  );
  expect(screen.getByRole('combobox', { name: /Sequence/i })).toHaveTextContent('Dose 11');
  expect(onChange).not.toHaveBeenCalled();
});
