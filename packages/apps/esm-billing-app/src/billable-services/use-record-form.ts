import {
  getCoreTranslation,
  getUserFacingErrorMessage,
  showSnackbar,
  type Workspace2DefinitionProps,
} from '@openmrs/esm-framework';
import { type FormNotice, isNameTaken } from '@openmrs/esm-patient-common-lib';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

interface RecordFormOptions extends Pick<Workspace2DefinitionProps, 'closeWorkspace'> {
  records: Array<{ name: string; uuid: string }>;
  refresh: () => void;
  /** The record that the form changes, when it does not add a new one. */
  uuid?: string;
}

/** What the forms of this section share: a name that no other record has, and how they end. */
export function useRecordForm({ closeWorkspace, records, refresh, uuid }: RecordFormOptions) {
  const { t } = useTranslation();
  const [notice, setNotice] = useState<FormNotice | null>(null);

  const checkName = (name: string) => {
    if (!name.trim()) {
      return getCoreTranslation('required');
    }
    return !isNameTaken(records, name, uuid) || t('nameTaken', 'This name is already in use');
  };

  const finish = (title: string, name: string) => {
    refresh();
    showSnackbar({ kind: 'success', subtitle: name, title });
    closeWorkspace({ discardUnsavedChanges: true });
  };

  /** Closes the form when the server accepts the change, and keeps what was typed when it does not. */
  const send = async (change: Promise<unknown>, name: string, titles: { accepted: string; refused: string }) => {
    setNotice(null);
    try {
      await change;
    } catch (refusal) {
      setNotice({
        reason: getUserFacingErrorMessage(refusal, getCoreTranslation('tryAgain')),
        title: titles.refused,
      });
      return;
    }
    finish(titles.accepted, name);
  };

  return { checkName, finish, notice, send };
}
