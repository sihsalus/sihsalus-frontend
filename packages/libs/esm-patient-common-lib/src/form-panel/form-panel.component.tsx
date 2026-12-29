import { getCoreTranslation, Workspace2, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import React, { useState } from 'react';
import { FormButton, FormLayout, FormLoader } from '../form-layout';
import { InlineNotice } from '../inline-notice';

interface FormPanelProps extends Pick<Workspace2DefinitionProps, 'closeWorkspace'> {
  /** The form, which has to tell whether something typed in it would be lost. */
  children: (onDirtyChange: (isDirty: boolean) => void) => React.ReactNode;
  error?: unknown;
  /** Somebody else removed what the form was going to change. */
  isGone?: boolean;
  isLoading: boolean;
  title: string;
}

/** A form at the side of the page. It waits for what it needs, and asks before losing what was typed. */
export const FormPanel: React.FC<FormPanelProps> = ({ children, closeWorkspace, error, isGone, isLoading, title }) => {
  const [isDirty, setIsDirty] = useState(false);
  const [wasShown, setWasShown] = useState(false);
  let form: React.ReactNode = null;

  // Once somebody is filling the form, a list that cannot be read again must not take it away.
  const canBeShown = wasShown || (!isLoading && !error);
  if (canBeShown && !wasShown) {
    setWasShown(true);
  }

  if (isGone) {
    form = (
      <FormLayout
        buttons={
          <FormButton kind="secondary" onClick={() => closeWorkspace({ discardUnsavedChanges: true })}>
            {getCoreTranslation('close')}
          </FormButton>
        }
      >
        <InlineNotice subtitle={getCoreTranslation('removedByOther')} title={getCoreTranslation('noLongerHere')} />
      </FormLayout>
    );
  } else if (canBeShown) {
    form = children(setIsDirty);
  }

  return (
    <Workspace2 hasUnsavedChanges={isDirty} title={title}>
      <FormLoader error={canBeShown ? undefined : error} isLoading={!canBeShown}>
        {form}
      </FormLoader>
    </Workspace2>
  );
};
