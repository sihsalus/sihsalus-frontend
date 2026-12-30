import { WarningAltFilled } from '@carbon/react/icons';
import { launchWorkspace2, useAppContext } from '@openmrs/esm-framework';
import classNames from 'classnames';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { asWritten } from '../../constant';
import { useIsOnThisWard } from '../../hooks/useIsOnThisWard';
import { useStartVisitWindowProps } from '../../hooks/useStartVisitWindowProps';
import { type WardPatient, type WardViewContext } from '../../types';
import { CardItem } from '../row-elements/card-item.component';
import styles from '../ward-patient-card.scss';

interface IncorrectAdmissionWarningRowProps {
  wardPatient: WardPatient;
}

/**
 * Somebody can have a bed of the ward without being admitted to it. It says so once that is known for sure, and lets
 * whoever can do it put it right.
 */
const IncorrectAdmissionWarningRow: React.FC<IncorrectAdmissionWarningRowProps> = ({
  wardPatient: { inpatientAdmission, patient },
}) => {
  const { t } = useTranslation();
  const { wardPatientGroupDetails } = useAppContext<WardViewContext>('ward-view-context') ?? {};
  const isOnThisWard = useIsOnThisWard(inpatientAdmission);
  const startVisitWindowProps = useStartVisitWindowProps();

  if (isOnThisWard || !wardPatientGroupDetails?.areAdmissionsKnown) {
    return null;
  }

  const otherWard = inpatientAdmission?.currentInpatientLocation?.display;

  return (
    <div className={classNames(styles.wardPatientCardRow, styles.pendingItem, styles.warning)}>
      <CardItem
        action={{
          label: t('registerOnThisWard', 'Register on this ward'),
          onClick: () =>
            void launchWorkspace2(
              'create-admission-encounter-workspace',
              { selectedPatientUuid: patient.uuid },
              startVisitWindowProps,
            ),
        }}
        icon={WarningAltFilled}
      >
        {otherWard
          ? t('admittedTo', 'Admitted to {{locationName}}', { locationName: otherWard, ...asWritten })
          : t('noAdmission', 'No admission found')}
      </CardItem>
    </div>
  );
};

export default IncorrectAdmissionWarningRow;
