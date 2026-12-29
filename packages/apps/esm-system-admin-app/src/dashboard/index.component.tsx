import { ExtensionSlot } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';

import styles from './index.scss';

export const SystemAdministrationDashboard = () => {
  const { t } = useTranslation();

  return (
    <div className={styles.page}>
      <ExtensionSlot name="breadcrumbs-slot" />
      <h1 className={styles.title}>{t('systemAdmin', 'System Administration')}</h1>
      <ExtensionSlot className={styles.cards} name="system-admin-page-card-link-slot" />
    </div>
  );
};
