import { Button, Form, InlineLoading, Layer, TextInputSkeleton } from '@carbon/react';
import {
  type DefaultWorkspaceProps,
  getCoreTranslation,
  getUserFacingErrorMessage,
  isDesktop,
  useLayoutType,
} from '@openmrs/esm-framework';
import React, { useEffect, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldGrid } from '../form-fields/form-fields.component';
import { StockNotice } from '../stock-notice/stock-notice.component';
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

export interface FormNotice {
  reason: string;
  title: string;
}

interface StockFormLayoutProps {
  buttons: React.ReactNode;
  children: React.ReactNode;
  /** Why what was asked for could not be done. */
  notice?: FormNotice | null;
  /** What Enter does. Without it, as in a form where a barcode reader may send it, it does nothing. */
  onSubmit?: () => void;
}

/** A form of the module: its sections one after the other, and its buttons always in sight. */
export const StockForm: React.FC<StockFormLayoutProps> = ({ buttons, children, notice, onSubmit }) => {
  const fieldsAreGray = isDesktop(useLayoutType());

  return (
    // The workspace is white on a computer and gray on a tablet or a phone, and a field has to stand out in both.
    <Layer className={styles.layer} level={fieldsAreGray ? 0 : 1}>
      <Form
        className={styles.form}
        noValidate
        onSubmit={(event: React.FormEvent) => {
          event.preventDefault();
          onSubmit?.();
        }}
      >
        <div className={styles.sections}>{children}</div>
        <div className={styles.footer}>
          {notice ? <StockNotice kind="error" subtitle={notice.reason} title={notice.title} /> : null}
          <div className={styles.buttonSet}>{buttons}</div>
        </div>
      </Form>
    </Layer>
  );
};

interface FormSectionProps {
  children: React.ReactNode;
  /** What the section is for, when its title does not say it. */
  description?: string;
  title: string;
}

export const FormSection: React.FC<FormSectionProps> = ({ children, description, title }) => {
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className={styles.section}>
      <div className={styles.sectionHeader}>
        <h3 id={titleId}>{title}</h3>
        {description ? <p>{description}</p> : null}
      </div>
      {children}
    </section>
  );
};

interface FormButtonProps {
  children: string;
  disabled?: boolean;
  isWorking?: boolean;
  kind?: 'primary' | 'secondary';
  onClick?: () => void;
  type?: 'button' | 'submit';
}

export const FormButton: React.FC<FormButtonProps> = ({ children, isWorking, ...buttonProps }) => (
  <Button {...buttonProps} className={styles.button}>
    {isWorking ? <InlineLoading description={children} /> : children}
  </Button>
);

/** The two buttons of a form that is saved at once. */
export const SaveButtons: React.FC<{ isSaving: boolean; onCancel: () => void; saveName?: string }> = ({
  isSaving,
  onCancel,
  saveName = getCoreTranslation('save'),
}) => (
  <>
    <FormButton disabled={isSaving} kind="secondary" onClick={onCancel}>
      {getCoreTranslation('cancel')}
    </FormButton>
    <FormButton disabled={isSaving} isWorking={isSaving} type="submit">
      {saveName}
    </FormButton>
  </>
);

/** Waits for what a form needs to know before anything can be typed in it. */
export const FormLoader: React.FC<{ children: React.ReactNode; error?: unknown; isLoading: boolean }> = ({
  children,
  error: failure,
  isLoading,
}) => {
  const { t } = useTranslation();

  if (failure) {
    return (
      <div className={styles.sections}>
        <StockNotice
          kind="error"
          subtitle={getUserFacingErrorMessage(failure, t('tryAgain', 'Try again in a moment.'))}
          title={t('formNotLoaded', 'The form could not be loaded')}
        />
      </div>
    );
  }

  return isLoading ? (
    <div aria-busy="true" className={styles.sections}>
      <FieldGrid>
        <TextInputSkeleton />
        <TextInputSkeleton />
        <TextInputSkeleton />
        <TextInputSkeleton />
      </FieldGrid>
    </div>
  ) : (
    <>{children}</>
  );
};
