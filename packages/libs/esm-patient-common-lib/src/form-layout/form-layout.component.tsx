import { Button, Form, InlineLoading, TextInputSkeleton } from '@carbon/react';
import { getCoreTranslation, getUserFacingErrorMessage } from '@openmrs/esm-framework';
import React, { useId } from 'react';
import { FieldGrid } from '../form-fields';
import { InlineNotice } from '../inline-notice';
import styles from './form-layout.scss';

export interface FormNotice {
  reason: string;
  title: string;
}

export interface FormLayoutProps {
  buttons: React.ReactNode;
  children: React.ReactNode;
  /** Why what was asked for could not be done. */
  notice?: FormNotice | null;
  /** What Enter does. Without it, as in a form where a barcode reader may send it, it does nothing. */
  onSubmit?: () => void;
}

/** A form in a workspace: its sections one after the other, and its buttons always in sight. */
export const FormLayout: React.FC<FormLayoutProps> = ({ buttons, children, notice, onSubmit }) => (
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
      {notice ? <InlineNotice kind="error" subtitle={notice.reason} title={notice.title} /> : null}
      <div className={styles.buttonSet}>{buttons}</div>
    </div>
  </Form>
);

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
  if (failure) {
    return (
      <div className={styles.sections}>
        <InlineNotice
          kind="error"
          subtitle={getUserFacingErrorMessage(failure, getCoreTranslation('tryAgain'))}
          title={getCoreTranslation('formNotLoaded')}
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
