import type { i18n } from 'i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { useConfig } from '@openmrs/esm-react-utils/mock';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import styles from './datepicker.module.scss';
import { DEFAULT_MIN_DATE_FLOOR } from './defaults';
import { OpenmrsDatePicker } from './index';

window.i18next = { language: 'en' } as i18n;

describe('OpenmrsDatePicker', () => {
  beforeEach(() => {
    useConfig.mockReturnValue({
      preferredDateLocale: {
        en: 'en-GB',
      },
    });
  });

  describe('locale and format', () => {
    it('uses dd/mm/yyyy for english by default', () => {
      render(<OpenmrsDatePicker aria-label="datepicker" />);
      const input = screen.getByLabelText('datepicker');
      expect(input).toHaveTextContent('dd/mm/yyyy');
    });

    it('should respect the preferred date locale', () => {
      useConfig.mockReturnValue({
        preferredDateLocale: {
          en: 'en-US',
        },
      });
      render(<OpenmrsDatePicker aria-label="datepicker" />);
      const input = screen.getByLabelText('datepicker');
      expect(input).toHaveTextContent('mm/dd/yyyy');
    });

    it('should render RTL layout for Arabic locale', () => {
      window.i18next = { language: 'ar' } as i18n;
      useConfig.mockReturnValue({ preferredDateLocale: {} });

      render(<OpenmrsDatePicker aria-label="datepicker" />);
      const input = screen.getByLabelText('datepicker');
      const text = input.textContent?.replace(/\u200F/g, '');

      expect(text).toBe('يوم/شهر/سنة');

      window.i18next = { language: 'en' } as i18n;
    });

    it('should render RTL layout for Amharic locale', () => {
      window.i18next = { language: 'am' } as i18n;
      useConfig.mockReturnValue({ preferredDateLocale: {} });

      render(<OpenmrsDatePicker aria-label="datepicker" />);
      const input = screen.getByLabelText('datepicker');
      const text = input.textContent?.replace(/\u200F/g, '');

      expect(text).toBe('ቀቀ/ሚሜ/ዓዓዓዓ');

      window.i18next = { language: 'en' } as i18n;
    });
  });

  describe('labels and accessibility', () => {
    it('should work with aria-label when labelText is empty', () => {
      render(<OpenmrsDatePicker aria-label="Select appointment date" labelText="" />);
      const group = screen.getByRole('group', { name: /Select appointment date/i });
      expect(group).toBeInTheDocument();
      expect(screen.queryByText('Select appointment date')).not.toBeInTheDocument();
    });

    it('should render visible label when labelText is provided', () => {
      render(<OpenmrsDatePicker labelText="Appointment date" />);
      const labelText = screen.getByText('Appointment date');
      expect(labelText).toBeInTheDocument();
      expect(labelText).toHaveClass('cds--label');
      const group = screen.getByRole('group');
      expect(group).toBeInTheDocument();
    });

    it('should warn in development when neither labelText nor aria-label is provided', () => {
      const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      render(<OpenmrsDatePicker labelText="" />);
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        'OpenmrsDatePicker: You must provide either a visible label (labelText/label) or an aria-label for accessibility.',
      );
      consoleWarnSpy.mockRestore();
    });
  });

  describe('value display', () => {
    it('should display a prefilled date from the value prop', () => {
      render(<OpenmrsDatePicker aria-label="datepicker" value={new Date(2025, 2, 15)} />);
      const input = screen.getByLabelText('datepicker');
      expect(input).toHaveTextContent('15/03/2025');
    });

    it('should display a prefilled date from the defaultValue prop', () => {
      render(<OpenmrsDatePicker aria-label="datepicker" defaultValue={new Date(2025, 5, 18)} />);
      const input = screen.getByLabelText('datepicker');
      expect(input).toHaveTextContent('18/06/2025');
    });

    it('should focus the first editable segment instead of opening the calendar when the input is clicked', () => {
      const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(() => {});
      render(<OpenmrsDatePicker aria-label="datepicker" />);
      const input = screen.getByLabelText('datepicker');
      const inputWrapper = input.querySelector('[role="presentation"]');
      const daySegment = input.querySelector('[data-type="day"]');

      if (!inputWrapper) {
        throw new Error('Expected the editable date input wrapper to be rendered');
      }
      fireEvent.click(inputWrapper);

      expect(focusSpy).toHaveBeenCalledWith();
      expect(focusSpy.mock.instances).toContain(daySegment);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      focusSpy.mockRestore();
    });
  });

  describe('invalid state', () => {
    it('should display invalidText when invalid is true', () => {
      render(<OpenmrsDatePicker aria-label="datepicker" invalid={true} invalidText="Date is required" />);
      expect(screen.getByText('Date is required')).toBeInTheDocument();
    });

    it('should not display invalidText when invalid is false', () => {
      render(<OpenmrsDatePicker aria-label="datepicker" invalid={false} invalidText="Date is required" />);
      expect(screen.queryByText('Date is required')).not.toBeInTheDocument();
    });

    it('should display invalidText when isInvalid is true', () => {
      render(<OpenmrsDatePicker aria-label="datepicker" isInvalid={true} invalidText="Bad date" />);
      expect(screen.getByText('Bad date')).toBeInTheDocument();
    });
  });

  describe('disabled state', () => {
    it('should render disabled label styling when isDisabled is true', () => {
      render(<OpenmrsDatePicker labelText="Date" isDisabled={true} />);
      const label = screen.getByText('Date');
      expect(label).toHaveClass('cds--label--disabled');
    });
  });

  describe('onChange callbacks', () => {
    it('should log an error when both onChange and onChangeRaw are provided', () => {
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const onChange = vi.fn();
      const onChangeRaw = vi.fn();

      render(<OpenmrsDatePicker aria-label="datepicker" onChange={onChange} onChangeRaw={onChangeRaw} />);

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        'An OpenmrsDatePicker component was created with both onChange and onChangeRaw handlers defined. Only onChangeRaw will be used.',
      );
      consoleErrorSpy.mockRestore();
    });
  });

  describe('a date left incomplete', () => {
    // Focusing a part collapses the selection, and React Aria collapses it again each time the selection changes. A browser
    // reports no change the second time; happy-dom always does, which never ends.
    let collapse: { mockRestore: () => void };

    beforeEach(() => {
      const selection = Object.getPrototypeOf(window.getSelection()) as Selection;
      collapse = vi.spyOn(selection, 'collapse').mockImplementation(() => {});
    });

    afterEach(() => {
      collapse.mockRestore();
    });

    function deleteFrom(type: 'day' | 'month' | 'year', times = 1) {
      const input = screen.getByLabelText('datepicker');
      const part = input.querySelector<HTMLElement>(`[data-type="${type}"]`);
      if (!part) {
        throw new Error(`Expected the ${type} of the date to be rendered`);
      }
      act(() => part.focus());
      for (let count = 0; count < times; count++) {
        fireEvent.keyDown(part, { key: 'Backspace' });
      }
      return { input, part };
    }

    it('shows again the date that the form still holds', () => {
      const onChange = vi.fn();
      render(<OpenmrsDatePicker aria-label="datepicker" value={new Date(2025, 6, 31)} onChange={onChange} />);

      const { input, part } = deleteFrom('month');
      expect(input).toHaveTextContent('31/mm/2025');

      act(() => part.blur());
      expect(input).toHaveTextContent('31/07/2025');
      expect(onChange).not.toHaveBeenCalled();
    });

    it('goes back to the first date, not to the one that existed between two deleted digits', () => {
      const onChange = vi.fn();
      render(<OpenmrsDatePicker aria-label="datepicker" defaultValue={new Date(2025, 6, 21)} onChange={onChange} />);

      const { input, part } = deleteFrom('day', 2);
      expect(input).toHaveTextContent('dd/07/2025');
      expect(onChange.mock.lastCall?.[0].getDate()).toBe(2);

      act(() => part.blur());
      expect(input).toHaveTextContent('21/07/2025');
      expect(onChange.mock.lastCall?.[0].getDate()).toBe(21);
    });

    it('stays empty when the whole date is deleted', () => {
      const onChange = vi.fn();
      render(<OpenmrsDatePicker aria-label="datepicker" defaultValue={new Date(2025, 6, 21)} onChange={onChange} />);

      deleteFrom('day', 2);
      deleteFrom('month');
      const { input, part } = deleteFrom('year', 4);
      act(() => part.blur());

      expect(input).toHaveTextContent('dd/mm/yyyy');
      expect(onChange).toHaveBeenLastCalledWith(null);
    });

    it('keeps what was typed when only the window loses focus', () => {
      render(<OpenmrsDatePicker aria-label="datepicker" value={new Date(2025, 6, 31)} />);

      const { input, part } = deleteFrom('month');
      fireEvent.blur(part);
      expect(input).toHaveTextContent('31/mm/2025');
    });
  });

  describe('size prop', () => {
    /* eslint-disable testing-library/no-container, testing-library/no-node-access */
    it('should apply md size classes by default', () => {
      const { container } = render(<OpenmrsDatePicker aria-label="datepicker" />);
      const wrapper = container.querySelector('.cds--date-picker-input__wrapper')!;
      expect(wrapper).toHaveClass(styles.inputWrapperMd);
      expect(screen.getByRole('button')).toHaveClass(styles.flatButtonMd);
    });

    it('should apply sm size classes when size="sm"', () => {
      const { container } = render(<OpenmrsDatePicker aria-label="datepicker" size="sm" />);
      const wrapper = container.querySelector('.cds--date-picker-input__wrapper')!;
      expect(wrapper).toHaveClass(styles.inputWrapperSm);
      expect(screen.getByRole('button')).toHaveClass(styles.flatButtonSm);
    });

    it('should apply md size classes when size="md"', () => {
      const { container } = render(<OpenmrsDatePicker aria-label="datepicker" size="md" />);
      const wrapper = container.querySelector('.cds--date-picker-input__wrapper')!;
      expect(wrapper).toHaveClass(styles.inputWrapperMd);
      expect(screen.getByRole('button')).toHaveClass(styles.flatButtonMd);
    });

    it('should apply lg size classes when size="lg"', () => {
      const { container } = render(<OpenmrsDatePicker aria-label="datepicker" size="lg" />);
      const wrapper = container.querySelector('.cds--date-picker-input__wrapper')!;
      expect(wrapper).toHaveClass(styles.inputWrapperLg);
      expect(screen.getByRole('button')).toHaveClass(styles.flatButtonLg);
    });
    /* eslint-enable testing-library/no-container, testing-library/no-node-access */
  });

  describe('calendar popover', () => {
    it('should open the calendar popover when the calendar button is clicked', async () => {
      const user = userEvent.setup();
      render(<OpenmrsDatePicker aria-label="datepicker" />);

      const button = screen.getByRole('button');
      await user.click(button);

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByRole('grid')).toBeInTheDocument();
    });

    it('should clamp previous-month navigation at the default minDate floor when minDate is omitted', async () => {
      const user = userEvent.setup();
      render(
        <OpenmrsDatePicker
          aria-label="datepicker"
          value={new Date(DEFAULT_MIN_DATE_FLOOR.year, DEFAULT_MIN_DATE_FLOOR.month - 1, DEFAULT_MIN_DATE_FLOOR.day)}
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
