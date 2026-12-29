import { InlineNotice } from '@openmrs/esm-patient-common-lib';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { DamagedRosterError } from './roster.resource';

/** Says which setting of the server has to be corrected before anything can be read or changed. */
export const DamagedNotice: React.FC<{ answer: unknown }> = ({ answer }) => {
  const { t } = useTranslation();

  return answer instanceof DamagedRosterError ? (
    <InlineNotice
      kind="error"
      subtitle={t('damagedDescription', 'Pida a un administrador del sistema que revise el ajuste {{property}}.', {
        property: answer.property,
      })}
      title={t('damaged', 'La programación guardada está dañada')}
    />
  ) : null;
};
