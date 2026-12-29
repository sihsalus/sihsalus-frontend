import { getCoreTranslation, Workspace2, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import { FormButton, FormLayout, FormLoader, InlineNotice } from '@openmrs/esm-patient-common-lib';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

interface FormPanelProps extends Pick<Workspace2DefinitionProps, 'closeWorkspace'> {
  /** The form, which has to tell whether something typed in it would be lost. */
  children: (onDirtyChange: (isDirty: boolean) => void) => React.ReactNode;
  error?: unknown;
  /** Somebody else removed what the form was going to change. */
  isGone: boolean;
  isLoading: boolean;
  title: string;
}

/** A form at the side of the page. It waits for what it needs, and asks before losing what was typed. */
export const FormPanel: React.FC<FormPanelProps> = ({ children, closeWorkspace, error, isGone, isLoading, title }) => {
  const { t } = useTranslation();
  const [isDirty, setIsDirty] = useState(false);
  let form: React.ReactNode = null;

  if (isGone) {
    form = (
      <FormLayout
        buttons={
          <FormButton kind="secondary" onClick={() => closeWorkspace({ discardUnsavedChanges: true })}>
            {getCoreTranslation('close')}
          </FormButton>
        }
      >
        <InlineNotice
          subtitle={t('goneReason', 'Somebody else removed it.')}
          title={t('gone', 'This is no longer here')}
        />
      </FormLayout>
    );
  } else if (!isLoading && !error) {
    form = children(setIsDirty);
  }

  return (
    <Workspace2 hasUnsavedChanges={isDirty} title={title}>
      <FormLoader error={error} isLoading={isLoading}>
        {form}
      </FormLoader>
    </Workspace2>
  );
};
