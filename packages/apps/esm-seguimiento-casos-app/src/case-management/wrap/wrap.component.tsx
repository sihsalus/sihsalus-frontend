import { Button } from '@carbon/react';
import { TaskAdd } from '@carbon/react/icons';
import {
  Assessment1Pictogram,
  launchWorkspace,
  PageHeader,
  PageHeaderContent,
  userHasAccess,
  useSession,
} from '@openmrs/esm-framework';
import React from 'react';
import { useTranslation } from 'react-i18next';

import { caseMonitoringEditPrivilege } from '../../utils/constants';
import CaseManagementTabs from '../tabs/case-management-tabs.component';

const WrapComponent: React.FC = () => {
  const { t } = useTranslation();
  const session = useSession();
  const canEdit = userHasAccess(caseMonitoringEditPrivilege, session?.user);

  return (
    <div className="omrs-main-content">
      <PageHeader>
        <PageHeaderContent
          title={t('caseManagemet', 'Case monitoring and follow-up')}
          illustration={<Assessment1Pictogram />}
        />
        {canEdit ? (
          <Button
            kind="tertiary"
            onClick={() =>
              launchWorkspace('case-management-form', {
                workspaceTitle: t('caseManagementFormTitle', 'Case follow-up form'),
              })
            }
            renderIcon={TaskAdd}
          >
            {t('addCase', 'Add follow-up')}
          </Button>
        ) : null}
      </PageHeader>
      <CaseManagementTabs />
    </div>
  );
};

export default WrapComponent;
