import { Button, InlineLoading } from '@carbon/react';
import { getPatientName, PatientBannerPatientInfo, PatientPhoto, usePatient } from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

import styles from './case-management.scss';

interface PatientInfoProps {
  onChange: () => void;
  patientUuid: string;
}

const PatientInfo: React.FC<PatientInfoProps> = ({ onChange, patientUuid }) => {
  const { t } = useTranslation();
  const { error, patient } = usePatient(patientUuid);

  return (
    <div className={styles.patient}>
      {patient ? (
        <>
          <div className={styles.photo}>
            <PatientPhoto patientName={getPatientName(patient)} patientUuid={patient.id} />
          </div>
          <PatientBannerPatientInfo patient={patient} />
        </>
      ) : error ? (
        <p>{t('errorLoadingPatient', 'Error loading patient information')}</p>
      ) : (
        <InlineLoading description={t('loadingData', 'Loading data')} />
      )}
      <Button className={styles.changePatient} kind="ghost" onClick={onChange} size="md">
        {t('changePatient', 'Change patient')}
      </Button>
    </div>
  );
};

export default PatientInfo;
