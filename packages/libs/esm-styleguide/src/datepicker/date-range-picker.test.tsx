import type { i18n } from 'i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { useConfig } from '@openmrs/esm-react-utils/mock';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import styles from './datepicker.module.scss';
import { DEFAULT_MIN_DATE_FLOOR } from './defaults';
import { OpenmrsDateRangePicker, type OpenmrsDateRangePickerProps } from './index';

describe('OpenmrsDateRangePicker', () => {
  beforeEach(() => {
    window.i18next = { language: 'en' } as i18n;

    useConfig.mockReturnValue({
      preferredDateLocale: {
        en: 'en-GB',
      },
    });
  });

  describe('locale and format', () => {
    it('uses dd/mm/yyyy for english by default', () => {
      render(<OpenmrsDateRangePicker aria-label="datepicker" />);

      const input = screen.getByLabelText('datepicker');
      expect(input).toHaveTextContent('dd/mm/yyyy–dd/mm/yyyy');
    });

    it('should respect the preferred date locale', () => {
      useConfig.mockReturnValue({
        preferredDateLocale: {
          en: 'en-US',
        },
      });
      render(<OpenmrsDateRangePicker aria-label="datepicker" />);
      const input = screen.getByLabelText('datepicker');
      expect(input).toHaveTextContent('mm/dd/yyyy–mm/dd/yyyy');
    });

    it('should render RTL layout for Arabic locale', () => {
      window.i18next = { language: 'ar' } as i18n;

      render(<OpenmrsDateRangePicker aria-label="datepicker" />);
      const input = screen.getByLabelText('datepicker');
      const text = input.textContent?.replace(/\u200F/g, '');

      expect(text).toBe('يوم/شهر/سنة–يوم/شهر/سنة');
    });

    it('should render RTL layout for Amharic locale', () => {
      window.i18next = { language: 'am' } as i18n;

      render(<OpenmrsDateRangePicker aria-label="datepicker" />);
      const input = screen.getByLabelText('datepicker');
      const text = input.textContent?.replace(/\u200F/g, '');

      expect(text).toBe('ቀቀ/ሚሜ/ዓዓዓዓ–ቀቀ/ሚሜ/ዓዓዓዓ');
    });
  });

  describe('labels and accessibility', () => {
    it('should work with aria-label when labelText is empty', () => {
      render(<OpenmrsDateRangePicker aria-label="Select date range" labelText="" />);
      const group = screen.getByRole('group', { name: /Select date range/i });
      expect(group).toBeInTheDocument();
      expect(screen.queryByText('Select date range')).not.toBeInTheDocument();
    });

    it('should render visible label when labelText is provided', () => {
      render(<OpenmrsDateRangePicker labelText="Date range" />);
      const labelText = screen.getByText('Date range');
      expect(labelText).toBeInTheDocument();
      expect(labelText).toHaveClass('cds--label');
      const group = screen.getByRole('group');
      expect(group).toBeInTheDocument();
    });

    it('should warn in development when neither labelText nor aria-label is provided', () => {
      const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      render(<OpenmrsDateRangePicker labelText="" />);
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        'OpenmrsDateRangePicker: You must provide either a visible label (labelText/label) or an aria-label for accessibility.',
      );
      consoleWarnSpy.mockRestore();
    });
  });

  describe('value display', () => {
    it('should display prefilled date range from form value', () => {
      render(
        <OpenmrsDateRangePicker
          aria-label="datepicker"
          startName="start"
          endName="end"
          value={[new Date(2025, 2, 15), new Date(2025, 5, 18)]}
        />,
      );
      const input = screen.getByLabelText('datepicker');
      expect(input).toHaveTextContent('15/03/2025–18/06/2025');
    });

    it('should display prefilled date range from defaultValue prop', () => {
      render(
        <OpenmrsDateRangePicker
          aria-label="datepicker"
          defaultValue={[new Date(2024, 0, 1), new Date(2024, 11, 31)]}
        />,
      );
      const input = screen.getByLabelText('datepicker');
      expect(input).toHaveTextContent('01/01/2024–31/12/2024');
    });
  });

  describe('invalid state', () => {
    it('should display invalidText when invalid is true', () => {
      render(<OpenmrsDateRangePicker aria-label="datepicker" invalid={true} invalidText="Invalid date range" />);
      expect(screen.getByText('Invalid date range')).toBeInTheDocument();
    });

    it('should not display invalidText when invalid is false', () => {
      render(<OpenmrsDateRangePicker aria-label="datepicker" invalid={false} invalidText="Invalid date range" />);
      expect(screen.queryByText('Invalid date range')).not.toBeInTheDocument();
    });

    it('should display invalidText when isInvalid is true', () => {
      render(<OpenmrsDateRangePicker aria-label="datepicker" isInvalid={true} invalidText="Bad range" />);
      expect(screen.getByText('Bad range')).toBeInTheDocument();
    });
  });

  describe('disabled state', () => {
    it('should render disabled label styling when isDisabled is true', () => {
      render(<OpenmrsDateRangePicker labelText="Date range" isDisabled={true} />);
      const label = screen.getByText('Date range');
      expect(label).toHaveClass('cds--label--disabled');
    });
  });

  describe('typing a range', () => {
    it('keeps the first date while the second one is missing', () => {
      const onChange = vi.fn();
      render(<ControlledPicker onChange={onChange} />);
      const [day, month, year, endDay, endMonth, endYear] = screen.getAllByRole('spinbutton');

      typeIn(day, '23');
      typeIn(month, '12');
      typeIn(year, '2026');
      expect(screen.getByLabelText('datepicker')).toHaveTextContent('23/12/2026–dd/mm/yyyy');
      expect(onChange).not.toHaveBeenCalled();

      typeIn(endDay, '24');
      typeIn(endMonth, '12');
      typeIn(endYear, '2026');
      expect(screen.getByLabelText('datepicker')).toHaveTextContent('23/12/2026–24/12/2026');
      expect(onChange).toHaveBeenLastCalledWith([new Date(2026, 11, 23), new Date(2026, 11, 24)]);
    });

    it('replaces one of the dates of a complete range', () => {
      const onChange = vi.fn();
      render(<ControlledPicker initial={[new Date(2026, 11, 24), new Date(2026, 11, 24)]} onChange={onChange} />);

      typeIn(screen.getAllByRole('spinbutton')[0], '19');

      expect(screen.getByLabelText('datepicker')).toHaveTextContent('19/12/2026–24/12/2026');
      expect(onChange).toHaveBeenLastCalledWith([new Date(2026, 11, 19), new Date(2026, 11, 24)]);
    });
  });

  describe('onChange callbacks', () => {
    it('should log an error when both onChange and onChangeRaw are provided', () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const onChange = vi.fn();
      const onChangeRaw = vi.fn();

      render(<OpenmrsDateRangePicker aria-label="datepicker" onChange={onChange} onChangeRaw={onChangeRaw} />);

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        'An OpenmrsDateRangePicker component was created with both onChange and onChangeRaw handlers defined. Only onChangeRaw will be used.',
      );
      consoleErrorSpy.mockRestore();
    });
  });

  describe('size prop', () => {
    /* eslint-disable testing-library/no-container, testing-library/no-node-access */
    const getInputsWrapper = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('div')).find((el) => el.className.includes('inputsWrapper')) ?? null;

    it('should apply md size classes by default', () => {
      const { container } = render(<OpenmrsDateRangePicker aria-label="datepicker" />);
      const wrapper = getInputsWrapper(container)!;
      expect(wrapper).toHaveClass(styles.inputsWrapperMd);
      expect(screen.getByRole('button')).toHaveClass(styles.flatButtonMd);
    });

    it('should apply sm size classes when size="sm"', () => {
      const { container } = render(<OpenmrsDateRangePicker aria-label="datepicker" size="sm" />);
      const wrapper = getInputsWrapper(container)!;
      expect(wrapper).toHaveClass(styles.inputsWrapperSm);
      expect(screen.getByRole('button')).toHaveClass(styles.flatButtonSm);
    });

    it('should apply md size classes when size="md"', () => {
      const { container } = render(<OpenmrsDateRangePicker aria-label="datepicker" size="md" />);
      const wrapper = getInputsWrapper(container)!;
      expect(wrapper).toHaveClass(styles.inputsWrapperMd);
      expect(screen.getByRole('button')).toHaveClass(styles.flatButtonMd);
    });

    it('should apply lg size classes when size="lg"', () => {
      const { container } = render(<OpenmrsDateRangePicker aria-label="datepicker" size="lg" />);
      const wrapper = getInputsWrapper(container)!;
      expect(wrapper).toHaveClass(styles.inputsWrapperLg);
      expect(screen.getByRole('button')).toHaveClass(styles.flatButtonLg);
    });
    /* eslint-enable testing-library/no-container, testing-library/no-node-access */
  });

  describe('calendar popover', () => {
    it('should open the calendar popover when the calendar button is clicked', async () => {
      const user = userEvent.setup();
      render(<OpenmrsDateRangePicker aria-label="datepicker" />);

      const button = screen.getByRole('button');
      await user.click(button);

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByRole('grid')).toBeInTheDocument();
    });

    it('should clamp previous-month navigation at the default minDate floor when minDate is omitted', async () => {
      const user = userEvent.setup();
      render(
        <OpenmrsDateRangePicker
          aria-label="datepicker"
          value={[
            new Date(DEFAULT_MIN_DATE_FLOOR.year, DEFAULT_MIN_DATE_FLOOR.month - 1, DEFAULT_MIN_DATE_FLOOR.day),
            new Date(DEFAULT_MIN_DATE_FLOOR.year, DEFAULT_MIN_DATE_FLOOR.month - 1, DEFAULT_MIN_DATE_FLOOR.day + 1),
          ]}
        />,
      );

      await user.click(screen.getByRole('button'));

      const dialog = screen.getByRole('dialog');
      const previousButton = within(dialog).getByRole('button', { name: /previous/i });

      expect(previousButton).toBeInTheDocument();
      expect(previousButton).toBeDisabled();
    });
  });
});

/** Writes in one part of a date, as the browser does. */
function typeIn(segment: HTMLElement, text: string) {
  for (const character of text) {
    fireEvent(
      segment,
      new InputEvent('beforeinput', { bubbles: true, cancelable: true, data: character, inputType: 'insertText' }),
    );
  }
}

/** A field whose value lives in the screen, as in the filters. It starts empty. */
function ControlledPicker({
  initial = [null, null],
  onChange,
}: {
  initial?: [Date | null, Date | null];
  onChange: OpenmrsDateRangePickerProps['onChange'];
}) {
  const [value, setValue] = useState<OpenmrsDateRangePickerProps['value']>(initial);
  return (
    <OpenmrsDateRangePicker
      aria-label="datepicker"
      value={value}
      onChange={(range) => {
        setValue(range);
        onChange?.(range);
      }}
    />
  );
}
