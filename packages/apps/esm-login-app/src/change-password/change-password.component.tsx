import { Tile } from '@carbon/react';
import { showSnackbar } from '@openmrs/esm-framework';
import React, { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import Logo from '../logo.component';

import styles from './change-password.scss';
import ChangePasswordForm from './change-password-form.component';

const ChangePassword: React.FC = () => {
  const { t } = useTranslation();

  const handleChanged = useCallback(() => {
    showSnackbar({
      title: t('passwordChangedSuccessfully', 'Password changed successfully'),
      kind: 'success',
    });
  }, [t]);

  return (
    <div className={styles.container}>
      <Tile className={styles.changePasswordCard}>
        <div className={styles.alignCenter}>
          <Logo t={t} />
        </div>
        <ChangePasswordForm onChanged={handleChanged} />
      </Tile>
    </div>
  );
};

export default ChangePassword;
