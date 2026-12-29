import { Button, InlineLoading, ModalBody, ModalFooter, ModalHeader, TextArea } from '@carbon/react';
import { getCoreTranslation, getUserFacingErrorMessage } from '@openmrs/esm-framework';
import React, { useId, useRef, useState } from 'react';
import { InlineNotice } from '../inline-notice';
import styles from './removal.scss';

/** What the server keeps of a reason. */
const reasonLength = 255;

export interface RemovalModalProps {
  /** Whether the server keeps why it was removed, and refuses to remove it without a reason. */
  asksReason?: boolean;
  close: () => void;
  /** What changes when it is removed. */
  explanation: string;
  onRemove: (reason: string) => Promise<unknown>;
  /** What usually explains that the server refuses it. */
  refusalReason?: string;
  title: string;
}

/** Asks before removing something, and stays open with the reason when the server refuses it. */
export const RemovalModal: React.FC<RemovalModalProps> = ({
  asksReason,
  close,
  explanation,
  onRemove,
  refusalReason,
  title,
}) => {
  const reasonId = useId();
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [isReasonMissing, setIsReasonMissing] = useState(false);
  const [notice, setNotice] = useState('');
  const [reason, setReason] = useState('');

  const remove = async () => {
    if (asksReason && !reason.trim()) {
      setIsReasonMissing(true);
      reasonRef.current?.focus();
      return;
    }
    setIsRemoving(true);
    setNotice('');
    try {
      await onRemove(reason.trim());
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
        {asksReason ? (
          <TextArea
            className={styles.reason}
            enableCounter
            id={reasonId}
            invalid={isReasonMissing}
            invalidText={getCoreTranslation('required')}
            labelText={getCoreTranslation('reason')}
            maxCount={reasonLength}
            onChange={(event) => {
              setReason(event.target.value);
              setIsReasonMissing(false);
            }}
            ref={reasonRef}
            rows={2}
            value={reason}
          />
        ) : null}
        {notice ? (
          <div className={styles.notice}>
            <InlineNotice kind="error" subtitle={notice} title={getCoreTranslation('notDeleted')} />
          </div>
        ) : null}
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={close}>
          {getCoreTranslation('cancel')}
        </Button>
        <Button disabled={isRemoving} kind="danger" onClick={remove}>
          {isRemoving ? <InlineLoading description={getCoreTranslation('delete')} /> : getCoreTranslation('delete')}
        </Button>
      </ModalFooter>
    </>
  );
};
