import { ConfigurableLink, useConfig } from '@openmrs/esm-framework';
import React from 'react';
import type { ConfigObject } from '../config-schema';
import type { PatientProgram } from '../types';
import styles from './program-name.scss';
import { getProgramNavigationHref } from './program-navigation';

interface ProgramNameProps {
  enrollment: Pick<PatientProgram, 'dateCompleted' | 'display' | 'program'>;
  patientUuid: string;
}

/** The name of a program. It opens the page of the program in the chart when the program has one. */
export const ProgramName: React.FC<ProgramNameProps> = ({ enrollment, patientUuid }) => {
  const config = useConfig<ConfigObject>();
  const href = getProgramNavigationHref(
    patientUuid,
    enrollment.program?.uuid,
    config?.programNavigationTargets ?? [],
    enrollment.dateCompleted,
  );

  return href ? (
    <ConfigurableLink className={styles.link} to={href}>
      {enrollment.display}
    </ConfigurableLink>
  ) : (
    <>{enrollment.display}</>
  );
};
