import { Button } from '@carbon/react';
import { Add } from '@carbon/react/icons';
import { isDesktop, launchWorkspace2, useLayoutType, type Workspace2DefinitionProps } from '@openmrs/esm-framework';
import React, { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useCanEditWards } from '../hooks/useCanEditWards';
import { useStartVisitWindowProps } from '../hooks/useStartVisitWindowProps';
import useWardLocation from '../hooks/useWardLocation';
import AdmissionRequestsBar from './admission-requests-bar.component';
import WardFailures from './ward-failures.component';
import styles from './ward-view-header.scss';

const admitSelectedPatient = (
  selectedPatientUuid: string,
  _patient: fhir.Patient,
  launchChildWorkspace: Workspace2DefinitionProps['launchChildWorkspace'],
) => launchChildWorkspace('create-admission-encounter-workspace', { selectedPatientUuid });

interface WardViewHeaderProps {
  wardMetrics: ReactNode;
}

const WardViewHeader: React.FC<WardViewHeaderProps> = ({ wardMetrics }) => {
  const { t } = useTranslation();
  const { location } = useWardLocation();
  const canEdit = useCanEditWards();
  const layout = useLayoutType();
  const startVisitWindowProps = useStartVisitWindowProps();
  const buttonText = t('addPatientToWard', 'Add patient to ward');

  return (
    <div className={styles.wardViewHeader}>
      <div className={styles.title}>
        <h2>{location?.display}</h2>
        {canEdit ? (
          <Button
            onClick={() =>
              void launchWorkspace2(
                'ward-app-patient-search-workspace',
                { onPatientSelected: admitSelectedPatient, workspaceTitle: buttonText },
                startVisitWindowProps,
              )
            }
            renderIcon={Add}
            size={isDesktop(layout) ? 'md' : 'lg'}
          >
            {buttonText}
          </Button>
        ) : null}
      </div>
      {wardMetrics}
      <WardFailures />
      <AdmissionRequestsBar />
    </div>
  );
};

export default WardViewHeader;
