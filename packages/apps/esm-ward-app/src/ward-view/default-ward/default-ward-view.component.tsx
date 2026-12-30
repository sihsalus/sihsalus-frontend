import { useDefineAppContext } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import { useWardPatientGrouping } from '../../hooks/useWardPatientGrouping';
import { type WardViewContext } from '../../types';
import WardMetrics from '../../ward-view-header/ward-metrics.component';
import WardViewHeader from '../../ward-view-header/ward-view-header.component';
import Ward from '../ward.component';
import DefaultWardBeds from './default-ward-beds.component';
import DefaultWardPatientCardHeader from './default-ward-patient-card-header.component';
import DefaultWardPendingPatients from './default-ward-pending-patients.component';
import DefaultWardUnassignedPatients from './default-ward-unassigned-patients.component';

const DefaultWardView = () => {
  const wardPatientGroupDetails = useWardPatientGrouping();
  // A new value takes the shared one away for a moment from the panels that are reading it.
  const wardViewContext = useMemo<WardViewContext>(
    () => ({
      wardPatientGroupDetails,
      WardPatientHeader: DefaultWardPatientCardHeader,
      WardPendingPatients: DefaultWardPendingPatients,
    }),
    [wardPatientGroupDetails],
  );
  useDefineAppContext<WardViewContext>('ward-view-context', wardViewContext);

  return (
    <>
      <WardViewHeader wardMetrics={<WardMetrics />} />
      <Ward wardBeds={<DefaultWardBeds />} wardUnassignedPatients={<DefaultWardUnassignedPatients />} />
    </>
  );
};

export default DefaultWardView;
