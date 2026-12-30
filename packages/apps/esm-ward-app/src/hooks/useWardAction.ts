import {
  closeWorkspaceGroup2,
  getCoreTranslation,
  getUserFacingErrorMessage,
  showSnackbar,
  useAppContext,
  useSession,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import { type FormNotice } from '@openmrs/esm-patient-common-lib';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WardPatient, WardViewContext } from '../types';
import { getPatientDisplayName } from '../utils';
import { useCreateEncounter } from '../ward.resource';
import { type EmrApiConfigurationResponse } from './useEmrConfiguration';

interface WardAction {
  /** What the notices say once it is done for somebody, and when it could not be done. */
  describe: (patientName: string) => { done: string; failed: string };
  /** Whether there may be more to do for the same patient, whose other panels then stay open. */
  leavesPatientOpen?: boolean;
  patients: Array<WardPatient>;
  /**
   * It is refused only when nothing was saved. When something is left to do after saving the main part, it says what.
   */
  run: (wardPatient: WardPatient) => Promise<FormNotice | undefined>;
}

/**
 * What every form of the ward does: it registers something for a patient, and for those who go with them, in the name
 * of whoever is signed in. What was already saved is never asked for again: the form stays open only when nothing was.
 *
 * @param isConfigured whether the server has all that is needed to save it
 */
export function useWardAction(
  closeWorkspace: Workspace2DefinitionProps['closeWorkspace'],
  isConfigured: (emrConfiguration: EmrApiConfigurationResponse) => unknown,
) {
  const { t } = useTranslation();
  const { currentProvider } = useSession();
  const { wardPatientGroupDetails } = useAppContext<WardViewContext>('ward-view-context') ?? {};
  const { createEncounter, emrConfiguration, errorFetchingEmrConfiguration } = useCreateEncounter();
  const [isSaving, setIsSaving] = useState(false);
  const [refusal, setRefusal] = useState<FormNotice | null>(null);

  let obstacle: FormNotice | null = null;
  if (errorFetchingEmrConfiguration) {
    obstacle = { reason: getCoreTranslation('tryAgain'), title: getCoreTranslation('formNotLoaded') };
  } else if (emrConfiguration && !isConfigured(emrConfiguration)) {
    obstacle = {
      reason: t('configurationMissingHelp', 'Ask a system administrator to complete the hospitalization settings.'),
      title: t('configurationMissing', 'The server is not ready to save this'),
    };
  } else if (!currentProvider?.uuid) {
    obstacle = {
      reason: t('providerMissingHelp', 'Ask a system administrator to register you as a provider.'),
      title: t('providerMissing', 'Your user is not registered as health personnel'),
    };
  }

  const perform = async ({ describe, leavesPatientOpen, patients, run }: WardAction) => {
    setIsSaving(true);
    setRefusal(null);

    const results = await Promise.allSettled(patients.map(run));
    const refusals: Array<FormNotice> = [];

    results.forEach((result, index) => {
      const { done, failed } = describe(getPatientDisplayName(patients[index]));

      if (result.status === 'rejected') {
        refusals.push({
          reason: getUserFacingErrorMessage(
            result.reason,
            t('nothingWasSaved', 'Nothing was saved. Try again in a moment.'),
            { logContext: 'Ward action' },
          ),
          title: failed,
        });
        return;
      }

      showSnackbar({ kind: 'success', title: done });
      if (result.value) {
        showSnackbar({ kind: 'warning', subtitle: result.value.reason, title: result.value.title });
      }
    });

    setIsSaving(false);
    void wardPatientGroupDetails?.mutate();

    if (refusals.length === patients.length) {
      setRefusal(refusals[0]);
      return;
    }

    for (const { reason, title } of refusals) {
      showSnackbar({ kind: 'error', subtitle: reason, title });
    }
    await closeWorkspace({ discardUnsavedChanges: true });
    if (!leavesPatientOpen) {
      closeWorkspaceGroup2();
    }
  };

  return {
    createEncounter,
    emrConfiguration,
    isReady: Boolean(emrConfiguration) && !obstacle,
    isSaving,
    notice: refusal ?? obstacle,
    perform,
  };
}
