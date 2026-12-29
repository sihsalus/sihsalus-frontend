import { Button, InlineLoading, ModalBody, ModalFooter, ModalHeader } from '@carbon/react';
import { getCoreTranslation, getUserFacingErrorMessage } from '@openmrs/esm-framework';
import { InlineNotice } from '@openmrs/esm-patient-common-lib';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './removal.scss';

export interface RemovalModalProps {
  close: () => void;
  /** What changes when it is removed. */
  explanation: string;
  onRemove: () => Promise<unknown>;
  /** What usually explains that the server refuses it. */
  refusalReason?: string;
  title: string;
}

const RemovalModal: React.FC<RemovalModalProps> = ({ close, explanation, onRemove, refusalReason, title }) => {
  const { t } = useTranslation();
  const [isRemoving, setIsRemoving] = useState(false);
  const [notice, setNotice] = useState('');

  const remove = async () => {
    setIsRemoving(true);
    setNotice('');
    try {
      await onRemove();
    } catch (refusal) {
      setNotice(getUserFacingErrorMessage(refusal, refusalReason ?? getCoreTranslation('tryAgain')));
      setIsRemoving(false);
      return;
    }
    close();
  };

  return (
    <>
      <ModalHeader closeModal={close} title={title} />
      <ModalBody>
        <p className={styles.explanation}>{explanation}</p>
        {notice ? (
          <div className={styles.notice}>
            <InlineNotice kind="error" subtitle={notice} title={t('notRemoved', 'It could not be removed')} />
          </div>
        ) : null}
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={close}>
          {getCoreTranslation('cancel')}
        </Button>
        <Button disabled={isRemoving} kind="danger" onClick={remove}>
          {isRemoving ? <InlineLoading description={t('remove', 'Remove')} /> : t('remove', 'Remove')}
        </Button>
      </ModalFooter>
    </>
  );
};

export default RemovalModal;
