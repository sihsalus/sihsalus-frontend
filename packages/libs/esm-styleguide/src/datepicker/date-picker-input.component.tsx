import { createCalendar } from '@internationalized/date';
import { useDateField } from '@react-aria/datepicker';
import { useDateFieldState } from '@react-stately/datepicker';
import { cloneElement, forwardRef, type MouseEvent as ReactMouseEvent, useCallback, useRef } from 'react';
import {
  DateFieldContext,
  DateFieldStateContext,
  type DateInputProps,
  Group,
  GroupContext,
  Input,
  InputContext,
  Provider,
  useContextProps,
  useLocale,
} from 'react-aria-components';

interface OpenmrsDateInputProps {
  id?: string;
}

/**
 * This is the standard React Aria Components DatePickerInput with Carbon-compatible focus behaviour.
 * Clicking the input focuses its first editable segment so a date can be entered from the keyboard;
 * the adjacent calendar button remains responsible for opening the calendar.
 */
export const DatePickerInput = /*#__PURE__*/ forwardRef<HTMLDivElement, DateInputProps & OpenmrsDateInputProps>(
  function DatePickerInput(props, ref) {
    const [dateFieldProps, fieldRef] = useContextProps({ slot: props.slot }, ref, DateFieldContext);
    const { locale } = useLocale();
    const state = useDateFieldState({
      ...dateFieldProps,
      locale,
      createCalendar,
    });

    const inputRef = useRef<HTMLInputElement>(null);
    // React Aria keeps the last full date while part of it is deleted, so the field would show 31/mm/2025 and the form
    // would still hold 31/07/2025. Leaving the field puts back what the form holds: the last full date, or nothing.
    const onBlur = () => {
      // Switching to another window also fires blur, but the field stays active and what was typed is still useful.
      const isStillActive = fieldRef.current?.contains(document.activeElement);
      if (!isStillActive && state.segments.some((segment) => segment.isEditable && segment.isPlaceholder)) {
        state.setValue(state.value);
      }
    };
    const { fieldProps, inputProps } = useDateField({ ...dateFieldProps, inputRef, onBlur }, state, fieldRef);

    const onClick = useCallback(
      (event: ReactMouseEvent<HTMLDivElement>) => {
        if (!state.isDisabled) {
          event.currentTarget.querySelector<HTMLElement>('[data-type]:not([data-readonly])')?.focus();
        }
      },
      [state.isDisabled],
    );

    return (
      <Provider
        values={[
          [DateFieldStateContext, state],
          [InputContext, { ...inputProps, ref: inputRef }],
          [GroupContext, { ...fieldProps, ref: fieldRef, isInvalid: state.isInvalid }],
        ]}
      >
        <Group
          {...props}
          id={props.id}
          ref={ref}
          slot={props.slot || undefined}
          className={props.className}
          isDisabled={state.isDisabled}
          isInvalid={state.isInvalid}
          onClick={onClick}
        >
          {state.segments.map((segment, i) => cloneElement(props.children(segment), { key: i }))}
        </Group>
        <Input />
      </Provider>
    );
  },
);
