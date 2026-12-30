import { Button, ButtonSet, Form, InlineLoading } from '@carbon/react';
import {
  type DefaultWorkspaceProps,
  getUserFacingErrorMessage,
  OpenmrsDatePicker,
  parseDate,
  showSnackbar,
  useSession,
} from '@openmrs/esm-framework';
import React from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { closeCase, usePatientCases } from './case-management.resource';
import styles from './case-management.scss';

interface EndRelationshipWorkspaceProps extends DefaultWorkspaceProps {
  patientName: string;
  relationshipUuid: string;
  startDate: string | null;
}

const CloseCaseForm: React.FC<EndRelationshipWorkspaceProps> = ({
  closeWorkspace,
  closeWorkspaceWithSavedChanges,
  patientName,
  relationshipUuid,
  startDate,
}) => {
  const { t } = useTranslation();
  const { user } = useSession();
  const { refresh } = usePatientCases(user?.person?.uuid);
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<{ endDate: Date }>({ defaultValues: { endDate: new Date() } });

  const onSubmit = async ({ endDate }: { endDate: Date }) => {
    try {
      await closeCase(relationshipUuid, endDate);
      void refresh();
      showSnackbar({ isLowContrast: true, kind: 'success', title: t('caseClosed', 'Follow-up closed') });
      closeWorkspaceWithSavedChanges();
    } catch (error) {
      showSnackbar({
        kind: 'error',
        title: t('caseNotClosed', 'The follow-up was not closed'),
        subtitle: getUserFacingErrorMessage(error, t('tryAgain', 'Try again.')),
      });
    }
  };

  return (
    <div className={styles.workspace}>
      <Form className={styles.form} onSubmit={handleSubmit(onSubmit)}>
        <div className={styles.fields}>
          <p className={styles.patientName}>{patientName}</p>
          <p className={styles.explanation}>
            {t(
              'closeCaseExplanation',
              'It will move to the closed follow-ups. To resume it you will need to add another one.',
            )}
          </p>
          <Controller
            name="endDate"
            control={control}
            rules={{ required: t('endDateRequired', 'Enter the end date') }}
            render={({ field, fieldState }) => (
              <OpenmrsDatePicker
                {...field}
                id="case-end-date"
                invalid={Boolean(fieldState.error)}
                invalidText={fieldState.error?.message}
                labelText={t('endDate', 'End date')}
                maxDate={new Date()}
                minDate={startDate ? parseDate(startDate) : undefined}
              />
            )}
          />
        </div>
        <ButtonSet className={styles.buttonSet}>
          <Button className={styles.button} kind="secondary" onClick={() => closeWorkspace()}>
            {t('cancel', 'Cancel')}
          </Button>
          <Button className={styles.button} disabled={isSubmitting} type="submit">
            {isSubmitting ? (
              <InlineLoading description={t('saving', 'Saving...')} />
            ) : (
              t('discontinue', 'Close follow-up')
            )}
          </Button>
        </ButtonSet>
      </Form>
    </div>
  );
};

/** Opening it for another case while it is open must not keep the date chosen for the first one. */
const EndRelationshipWorkspace: React.FC<EndRelationshipWorkspaceProps> = (props) => (
  <CloseCaseForm key={props.relationshipUuid} {...props} />
);

export default EndRelationshipWorkspace;
