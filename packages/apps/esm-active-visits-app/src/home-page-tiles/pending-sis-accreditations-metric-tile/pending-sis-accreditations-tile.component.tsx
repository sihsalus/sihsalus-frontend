import { useConfig } from '@openmrs/esm-framework';
import { MetricTile } from '@openmrs/esm-patient-common-lib';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { type ActiveVisitsConfigSchema } from '../../config-schema';
import { usePendingSisAccreditations } from '../../pending-sis-accreditations/pending-sis-accreditations.resource';

const PendingSisAccreditationsTile = () => {
  const { t } = useTranslation();
  const config = useConfig<ActiveVisitsConfigSchema>();
  const { pendingVisits, error, isLoading } = usePendingSisAccreditations(config.pendingSisAccreditations);
  const pendingPatients = useMemo(
    () => new Set(pendingVisits.map((visit) => visit.patientUuid || `visit:${visit.visitUuid}`)).size,
    [pendingVisits],
  );
  const spaBase = (globalThis.spaBase ?? globalThis.getOpenmrsSpaBase()).replace(/\/$/, '');

  return (
    <MetricTile
      href={`${spaBase}/home/home#pending-sis-accreditations`}
      label={t('patientsPendingSisAccreditation', 'Pacientes por acreditar')}
      value={isLoading || error ? undefined : pendingPatients}
    />
  );
};

export default PendingSisAccreditationsTile;
