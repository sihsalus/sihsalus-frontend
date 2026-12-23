import {
  Button,
  InlineNotification,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Stack,
  TextArea,
} from '@carbon/react';
import { getUserFacingErrorMessage, showSnackbar, useConfig } from '@openmrs/esm-framework';
import { RequirePrivilege } from '@sihsalus/esm-rbac';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { ReferralsConfig } from './config-schema';
import { counterReferralPrivilege } from './constants';
import { CounterReferralExistsError, saveCounterReferral } from './referrals.resource';

export interface CounterReferralModalProps {
  closeModal: () => void;
  encounterUuid: string;
  destination?: string | null;
  patientName?: string | null;
  onSaved?: () => unknown;
}

const CounterReferralForm: React.FC<CounterReferralModalProps> = ({
  closeModal,
  destination,
  encounterUuid,
  onSaved,
  patientName,
}) => {
  const { t } = useTranslation();
  const { concepts } = useConfig<ReferralsConfig>();
  const [response, setResponse] = useState('');
  const [conditionUuid, setConditionUuid] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSave = async () => {
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await saveCounterReferral({ encounterUuid, response, conditionUuid, concepts });
    } catch (error) {
      setErrorMessage(
        error instanceof CounterReferralExistsError
          ? t('counterReferralExists', 'This referral already has a counter-referral. Reload the list to see it.')
          : getUserFacingErrorMessage(
              error,
              t('counterReferralSaveError', 'The counter-referral could not be saved. Try again.'),
              { logContext: 'Save counter-referral' },
            ),
      );
      setIsSaving(false);
      return;
    }
    showSnackbar({
      isLowContrast: true,
      kind: 'success',
      title: t('counterReferralSaved', 'Counter-referral recorded'),
    });
    void onSaved?.();
    closeModal();
  };

  return (
    <>
      <ModalHeader closeModal={closeModal} title={t('recordCounterReferral', 'Record counter-referral')}>
        <p>{[patientName, destination].filter(Boolean).join(' · ')}</p>
      </ModalHeader>
      <ModalBody>
        <Stack gap={5}>
          {errorMessage ? <InlineNotification hideCloseButton kind="error" lowContrast title={errorMessage} /> : null}
          <TextArea
            id="counter-referral-response"
            labelText={t('counterReferralResponse', 'Response from the destination facility')}
            onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) => setResponse(event.target.value)}
            rows={5}
            value={response}
          />
          <Select
            id="counter-referral-condition"
            labelText={t('returnCondition', 'Condition of the patient on return')}
            onChange={(event: React.ChangeEvent<HTMLSelectElement>) => setConditionUuid(event.target.value)}
            value={conditionUuid}
          >
            <SelectItem disabled hidden text={t('selectAnOption', 'Select an option')} value="" />
            <SelectItem text={t('improved', 'Improved')} value={concepts.improved} />
            <SelectItem text={t('unchanged', 'Unchanged')} value={concepts.unchanged} />
            <SelectItem text={t('worsened', 'Worsened')} value={concepts.worsened} />
            <SelectItem text={t('deceased', 'Deceased')} value={concepts.deceased} />
          </Select>
        </Stack>
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={closeModal}>
          {t('cancel', 'Cancel')}
        </Button>
        <Button disabled={isSaving || !response.trim() || !conditionUuid} onClick={handleSave}>
          {isSaving ? t('saving', 'Saving...') : t('save', 'Save')}
        </Button>
      </ModalFooter>
    </>
  );
};

const CounterReferralModal: React.FC<CounterReferralModalProps> = (props) => (
  <RequirePrivilege privilege={counterReferralPrivilege}>
    <CounterReferralForm {...props} />
  </RequirePrivilege>
);

export default CounterReferralModal;
