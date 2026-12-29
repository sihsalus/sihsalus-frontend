import { Button, IconButton } from '@carbon/react';
import { Add, TrashCan } from '@carbon/react/icons';
import { isDesktop, useLayoutType } from '@openmrs/esm-framework';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './form-lines.scss';

interface FormLinesProps<Line> {
  addText: string;
  /** What tells a line apart from the others, for whoever cannot see the button beside it. */
  getName: (index: number) => string;
  /** Whether a line has to stay. */
  isFixed?: (index: number) => boolean;
  lines: Array<Line>;
  /** Without it no more lines can be added. */
  onAdd?: () => void;
  onRemove: (index: number) => void;
  renderLine: (line: Line, index: number) => React.ReactNode;
}

/** Lines of a form that are all alike. Each one can be removed, and after them there is a button to add another. */
export function FormLines<Line extends { id: string }>({
  addText,
  getName,
  isFixed,
  lines,
  onAdd,
  onRemove,
  renderLine,
}: FormLinesProps<Line>) {
  const { t } = useTranslation();
  const addRef = useRef<HTMLButtonElement>(null);
  const [removals, setRemovals] = useState(0);
  const size = isDesktop(useLayoutType()) ? 'md' : 'lg';

  // The button that was pressed goes away with its line, so whoever uses the keyboard goes on from the next one.
  useEffect(() => {
    if (removals) {
      addRef.current?.focus();
    }
  }, [removals]);

  return (
    <>
      {lines.length ? (
        <ul className={styles.lines}>
          {lines.map((line, index) => (
            <li className={styles.line} key={line.id}>
              {renderLine(line, index)}
              {isFixed?.(index) ? null : (
                <IconButton
                  align="left"
                  kind="ghost"
                  label={t('removeNamed', 'Remove {{name}}', {
                    name: getName(index),
                    interpolation: { escapeValue: false },
                  })}
                  onClick={() => {
                    onRemove(index);
                    setRemovals((times) => times + 1);
                  }}
                  size={size}
                >
                  <TrashCan />
                </IconButton>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {onAdd ? (
        <Button className={styles.add} kind="tertiary" onClick={onAdd} ref={addRef} renderIcon={Add} size={size}>
          {addText}
        </Button>
      ) : null}
    </>
  );
}

/** A line that can only be removed. */
export const LineText: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className={styles.text}>{children}</p>
);
