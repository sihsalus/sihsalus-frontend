import { Button } from '@carbon/react';
import { Add } from '@carbon/react/icons';
import {
  isDesktop,
  launchWorkspace,
  PageHeader,
  PageHeaderContent,
  ServiceQueuesPictogram,
  useLayoutType,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { emergencyEditPrivilege, WORKSPACES } from '../../constants';
import styles from './emergency-header.scss';

const EmergencyHeader: React.FC = () => {
  const { t } = useTranslation();
  const isTouch = !isDesktop(useLayoutType());
  const canEdit = userHasAccess(emergencyEditPrivilege, useSession()?.user);
  const addPatient = t('newEmergencyPatient', 'Add patient');

  return (
    <PageHeader className={styles.header}>
      <PageHeaderContent
        illustration={<ServiceQueuesPictogram />}
        title={t('emergencyDepartment', 'Emergency Services')}
      />
      {canEdit && (
        <Button
          onClick={() => launchWorkspace(WORKSPACES.EMERGENCY_WORKFLOW, { workspaceTitle: addPatient })}
          renderIcon={Add}
          size={isTouch ? 'lg' : 'md'}
        >
          {addPatient}
        </Button>
      )}
    </PageHeader>
  );
};

export default EmergencyHeader;
