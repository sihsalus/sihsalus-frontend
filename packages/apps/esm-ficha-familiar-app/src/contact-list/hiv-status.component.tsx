import { InlineLoading } from '@carbon/react';
import { getCoreTranslation } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

import useRelativeHivEnrollment from '../hooks/useRelativeHivEnrollment';
import useRelativeHTSEncounter from '../hooks/useRelativeHTSEncounter';
import { getHivStatusBasedOnEnrollmentAndHTSEncounters } from './contact-list.resource';

interface HIVStatusProps {
  relativeUuid: string;
}

const HIVStatus: React.FC<HIVStatusProps> = ({ relativeUuid }) => {
  const { t } = useTranslation();
  const { enrollment, error: enrollmentFailure, isLoading } = useRelativeHivEnrollment(relativeUuid);
  const { encounters, error: encountersFailure, isLoading: encounterLoading } = useRelativeHTSEncounter(relativeUuid);

  if (isLoading || encounterLoading) {
    return <InlineLoading description={getCoreTranslation('loading')} />;
  }

  const status = getHivStatusBasedOnEnrollmentAndHTSEncounters(encounters, enrollment);
  if (status !== 'Positive' && (enrollmentFailure || encountersFailure)) {
    return <>{t('hivStatusNotLoaded', 'It could not be read')}</>;
  }

  return (
    <>
      {
        {
          Negative: t('hivStatusNegative', 'Negative'),
          Positive: t('hivStatusPositive', 'Positive'),
          Unknown: t('hivStatusUnknown', 'Unknown'),
        }[status]
      }
    </>
  );
};

export default HIVStatus;
