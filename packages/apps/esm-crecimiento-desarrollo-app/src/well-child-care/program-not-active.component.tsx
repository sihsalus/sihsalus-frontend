import { ActionableNotification, InlineNotification } from '@carbon/react';
import { userHasAccess, useSession } from '@openmrs/esm-framework';
import { launchPatientWorkspace } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';

/** Same privileges the programs app requires to enroll a patient. */
const enrollmentPrivileges = ['app:hoja.clinica.programas.editar', 'Add Patient Programs'];

export default function ProgramNotActive() {
  const { t } = useTranslation('@sihsalus/esm-cred-app');
  const session = useSession();
  const canEnroll = enrollmentPrivileges.every((privilege) => userHasAccess(privilege, session?.user));
  const title = t('credProgramNotActive');
  const subtitle = t('credProgramNotActiveDescription');

  return canEnroll ? (
    <ActionableNotification
      inline
      kind="info"
      lowContrast
      hideCloseButton
      title={title}
      subtitle={subtitle}
      actionButtonLabel={t('credEnrollInProgram')}
      onActionButtonClick={() => launchPatientWorkspace('programs-form-workspace')}
      role="status"
    />
  ) : (
    <InlineNotification kind="info" lowContrast hideCloseButton title={title} subtitle={subtitle} />
  );
}
