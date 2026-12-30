import { useDefineAppContext } from '@openmrs/esm-framework';
import { useMemo } from 'react';
import { useWardPatientGrouping } from '../../hooks/useWardPatientGrouping';
import { type MaternalWardViewContext, WardMetricType, type WardViewContext } from '../../types';
import WardMetrics from '../../ward-view-header/ward-metrics.component';
import WardViewHeader from '../../ward-view-header/ward-view-header.component';
import Ward from '../ward.component';
import MaternalWardBeds from './maternal-ward-beds.component';
import MaternalWardPatientCardHeader from './maternal-ward-patient-card-header.component';
import MaternalWardPendingPatients from './maternal-ward-pending-patients.component';
import MaternalWardUnassignedPatients from './maternal-ward-unassigned-patients.component';
import { useMotherChildrenRelationshipsByPatient } from './maternal-ward-view.resource';

const MaternalWardView = () => {
  const wardPatientGroupDetails = useWardPatientGrouping();
  // A new value takes the shared one away for a moment from the panels that are reading it.
  const wardViewContext = useMemo<WardViewContext>(
    () => ({
      wardPatientGroupDetails,
      WardPatientHeader: MaternalWardPatientCardHeader,
      WardPendingPatients: MaternalWardPendingPatients,
    }),
    [wardPatientGroupDetails],
  );
  useDefineAppContext<WardViewContext>('ward-view-context', wardViewContext);
  const { allWardPatientUuids, isLoading } = wardPatientGroupDetails;

  const motherChildRelationships = useMotherChildrenRelationshipsByPatient(Array.from(allWardPatientUuids), !isLoading);
  const maternalWardViewContext = useMemo(() => ({ motherChildRelationships }), [motherChildRelationships]);
  useDefineAppContext<MaternalWardViewContext>('maternal-ward-view-context', maternalWardViewContext);

  const wardBeds = <MaternalWardBeds {...motherChildRelationships} />;
  const wardMetrics = (
    <WardMetrics
      metrics={[
        WardMetricType.PATIENTS,
        WardMetricType.FEMALES_OF_REPRODUCTIVE_AGE,
        WardMetricType.NEWBORNS,
        WardMetricType.FREE_BEDS,
        WardMetricType.TOTAL_BEDS,
        WardMetricType.PENDING_OUT,
      ]}
    />
  );

  return (
    <>
      <WardViewHeader wardMetrics={wardMetrics} />
      <Ward wardBeds={wardBeds} wardUnassignedPatients={<MaternalWardUnassignedPatients />} />
    </>
  );
};

export default MaternalWardView;
