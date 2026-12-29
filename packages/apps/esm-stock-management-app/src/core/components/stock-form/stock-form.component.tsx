import { Layer } from '@carbon/react';
import { type DefaultWorkspaceProps, isDesktop, useLayoutType } from '@openmrs/esm-framework';
import { FormLayout, type FormLayoutProps } from '@openmrs/esm-patient-common-lib';
import React, { useEffect } from 'react';
import styles from './stock-form.scss';

/** What every form of the module receives when it is opened with `openStockForm`. */
export type StockFormProps = DefaultWorkspaceProps & {
  /** Changes every time the form is opened, because the panel may keep the component of the previous one. */
  formKey?: number;
};

/** Asks before closing the form when something typed in it would be lost. */
export function usePromptBeforeClosing(
  isDirty: boolean,
  promptBeforeClosing: DefaultWorkspaceProps['promptBeforeClosing'],
) {
  useEffect(() => {
    promptBeforeClosing(() => isDirty);
  }, [isDirty, promptBeforeClosing]);
}

/** A form of the module: its sections one after the other, and its buttons always in sight. */
export const StockForm: React.FC<FormLayoutProps> = (props) => {
  const fieldsAreGray = isDesktop(useLayoutType());

  return (
    // The workspace is white on a computer and gray on a tablet or a phone, and a field has to stand out in both.
    <Layer className={styles.layer} level={fieldsAreGray ? 0 : 1}>
      <FormLayout {...props} />
    </Layer>
  );
};
